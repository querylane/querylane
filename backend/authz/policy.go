package authz

import (
	"context"
	"fmt"
	"maps"
	"regexp"
	"slices"

	pb "github.com/querylane/querylane/backend/protogen/querylane/authz/v1alpha1"
	"github.com/querylane/querylane/backend/resource"
)

type Config struct {
	AnonymousRole string          `koanf:"anonymous_role"`
	Roles         map[string]Role `koanf:"roles"`
}
type Role struct {
	Permissions []string `koanf:"permissions"`
}

type Restrictions struct {
	ReadOnly, Managed, Bootstrap, DisableSetup, Demo, DemoSQL bool
	// In demo mode only the configured database of each instance is accessible live.
	Databases map[string]string
}

type Principal struct{ ID, Role string }

type Policy struct {
	principal    Principal
	registry     *registry
	grants       map[pb.Permission]bool
	restrictions Restrictions
}

var roleName = regexp.MustCompile("^[a-z][a-z0-9_-]{0,62}$")

var (
	viewer  = []string{"instances.read", "catalog.read", "data.read", "data.read_cell", "activity.read", "metrics.read", "roles.read", "extensions.read"}
	analyst = slices.Concat(viewer, []string{"sql.query", "sql.explain", "sql.validate", "data.export", "insights.read"})
	demo    = []string{"instances.read", "activity.read", "metrics.read", "catalog.read", "data.read"}
)

func resolveRole(c *Config, r *registry, isDemo bool) (string, []string, error) {
	roles := map[string][]string{"viewer": viewer, "analyst": analyst, "admin": slices.Collect(maps.Keys(r.byKey))}
	if c == nil {
		if isDemo {
			return "demo", demo, nil
		}
		return "admin", roles["admin"], nil
	}
	for name, role := range c.Roles {
		if _, reserved := roles[name]; reserved || !roleName.MatchString(name) {
			return "", nil, fmt.Errorf("invalid or reserved role name %q", name)
		}
		for _, key := range role.Permissions {
			if r.byKey[key] == 0 {
				return "", nil, fmt.Errorf("role %q contains unknown permission %q", name, key)
			}
		}
		roles[name] = role.Permissions
	}
	keys, ok := roles[c.AnonymousRole]
	if !ok {
		return "", nil, fmt.Errorf("unknown anonymous_role %q", c.AnonymousRole)
	}
	return c.AnonymousRole, keys, nil
}

// Compile takes a snapshot. Later configuration changes cannot alter an in-flight decision.
func Compile(c *Config, limits Restrictions) (*Policy, error) {
	r, err := contract()
	if err != nil {
		return nil, err
	}
	name, keys, err := resolveRole(c, r, limits.Demo)
	if err != nil {
		return nil, err
	}
	limits.Databases = maps.Clone(limits.Databases)
	p := &Policy{registry: r, principal: Principal{ID: "anonymous", Role: name}, grants: make(map[pb.Permission]bool), restrictions: limits}
	for _, key := range keys {
		id := r.byKey[key]
		if id == 0 {
			return nil, fmt.Errorf("undefined permission %q", key)
		}
		if limits.permits(r.info[id]) {
			p.grants[id] = true
		}
	}
	if !p.Can("data.read") {
		delete(p.grants, r.byKey["data.read_cell"])
		delete(p.grants, r.byKey["data.export"])
	}
	return p, nil
}

func (l Restrictions) permits(info *pb.PermissionInfo) bool {
	key := info.Key
	if l.Demo {
		return slices.Contains(demo, key) || key == "data.read_cell" || key == "roles.read" || key == "extensions.read" ||
			(l.DemoSQL && (key == "sql.query" || key == "sql.validate" || key == "sql.explain"))
	}
	switch info.Effect {
	case pb.Effect_EFFECT_UNSPECIFIED:
		return false
	case pb.Effect_EFFECT_SETUP:
		return l.Bootstrap && !l.DisableSetup
	case pb.Effect_EFFECT_CONNECTION_TEST:
		return !l.ReadOnly && !l.Managed && !l.Bootstrap
	case pb.Effect_EFFECT_MUTATION:
		return !l.ReadOnly && (!l.Managed || key == "views.refresh")
	case pb.Effect_EFFECT_QUERY, pb.Effect_EFFECT_READ, pb.Effect_EFFECT_SENSITIVE:
		return true
	default:
		return false
	}
}

func (p *Policy) Can(key string) bool          { return p != nil && p.grants[p.registry.byKey[key]] }
func (p *Policy) Permissions() []pb.Permission { return slices.Sorted(maps.Keys(p.grants)) }
func (p *Policy) Allows(method string) bool {
	rule := p.registry.methods[method]
	if rule == nil {
		return false
	}
	if p.restrictions.Bootstrap && rule.GetPermission() == pb.Permission_PERMISSION_INSTANCES_TEST {
		return p.Can("setup.manage")
	}
	return rule.GetPublic() || p.grants[rule.GetPermission()]
}

// AllowsDatabase checks the target before opening a managed connection. The
// instance's existing PostgreSQL login is the only execution identity today.
func (p *Policy) AllowsDatabase(key string, db resource.DatabaseName) bool {
	if !p.Can(key) || db.IsZero() {
		return false
	}
	l := p.restrictions
	return !l.Demo || l.Databases[db.InstanceID] == db.DatabaseID
}

type contextKey struct{}

func (p *Policy) Context(ctx context.Context) context.Context {
	return context.WithValue(ctx, contextKey{}, p)
}

func FromContext(ctx context.Context) *Policy {
	p, _ := ctx.Value(contextKey{}).(*Policy)
	return p
}

func (p *Policy) PublicDemo() bool     { return p != nil && p.restrictions.Demo }
func (p *Policy) Principal() Principal { return p.principal }
