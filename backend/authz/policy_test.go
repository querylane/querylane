package authz

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rpc "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1/consolev1alpha1connect"
)

func TestAuthorizationMatrix(t *testing.T) {
	t.Parallel()
	for name, grants := range map[string]string{
		"viewer":  "instances.read activity.read catalog.read roles.read extensions.read data.read data.read_cell metrics.read",
		"analyst": "instances.read activity.read catalog.read roles.read extensions.read data.read data.read_cell metrics.read sql.query sql.validate sql.explain data.export insights.read",
		"admin":   "*", "empty": "",
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			c := &Config{AnonymousRole: name, Roles: map[string]Role{"empty": {}}}
			p, err := Compile(c, Restrictions{})
			require.NoError(t, err)
			require.Same(t, p, FromContext(p.Context(t.Context())))
			require.GreaterOrEqual(t, len(p.registry.methods), 50)
			for method, rule := range p.registry.methods {
				public := method == rpc.OnboardingServiceGetOnboardingStateProcedure || method == rpc.ConsoleServiceGetConsoleConfigProcedure
				assert.Equal(t, public, rule.GetPublic(), method)
				key := p.registry.info[rule.GetPermission()].GetKey()
				allowed := public || key != "setup.manage" && (grants == "*" || strings.Contains(" "+grants+" ", " "+key+" "))
				assert.Equal(t, allowed, p.Allows(method), method)
			}
			assert.False(t, p.Allows("/unknown"))
		})
	}
}

func TestRestrictions(t *testing.T) {
	t.Parallel()
	for name, limits := range map[string]Restrictions{"readonly": {ReadOnly: true}, "managed": {Managed: true}, "setup": {Bootstrap: true}, "disabled": {Bootstrap: true, DisableSetup: true}} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			p, err := Compile(nil, limits)
			require.NoError(t, err)
			assert.Equal(t, name == "setup", p.Allows(rpc.InstanceServiceTestInstanceConnectionProcedure))
			assert.Equal(t, name == "setup", p.Allows(rpc.OnboardingServiceSetupAppDatabaseProcedure))
			assert.Equal(t, name != "readonly", p.Allows(rpc.ViewServiceRefreshMaterializedViewProcedure))
			assert.True(t, p.Can("sql.query"))
			if limits.ReadOnly || limits.Managed {
				for _, key := range []string{"instances.create", "instances.update", "instances.delete", "instances.test"} {
					assert.False(t, p.Can(key), key)
				}
			}
		})
	}
}

func TestInvalidRoles(t *testing.T) {
	t.Parallel()
	for name, c := range map[string]Config{
		"missing": {}, "unknown": {AnonymousRole: "bad"}, "reserved": {AnonymousRole: "admin", Roles: map[string]Role{"admin": {}}},
		"typo": {AnonymousRole: "viewer", Roles: map[string]Role{"custom": {Permissions: []string{"sql.write"}}}},
	} {
		t.Run(name, func(t *testing.T) { t.Parallel(); _, err := Compile(&c, Restrictions{}); require.Error(t, err) })
	}
}
