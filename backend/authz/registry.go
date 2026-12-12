// Package authz compiles Querylane's protobuf contract and server-side grants.
package authz

import (
	"errors"
	"fmt"
	"strings"
	"sync"

	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	pb "github.com/querylane/querylane/backend/protogen/querylane/authz/v1alpha1"
	// Ensure the application descriptors are registered before scanning them.
	_ "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
)

type registry struct {
	byKey   map[string]pb.Permission
	info    map[pb.Permission]*pb.PermissionInfo
	methods map[string]*pb.MethodAuthz
}

var contract = sync.OnceValues(buildRegistry)

func buildRegistry() (*registry, error) {
	r := &registry{byKey: make(map[string]pb.Permission), info: make(map[pb.Permission]*pb.PermissionInfo), methods: make(map[string]*pb.MethodAuthz)}
	values := pb.Permission_PERMISSION_UNSPECIFIED.Descriptor().Values()
	for i := 1; i < values.Len(); i++ {
		v := values.Get(i)
		info, _ := proto.GetExtension(v.Options(), pb.E_PermissionInfo).(*pb.PermissionInfo)
		if info.GetKey() == "" || info.GetEffect() == 0 || info.GetEffect().Descriptor().Values().ByNumber(info.GetEffect().Number()) == nil || r.byKey[info.GetKey()] != 0 {
			return nil, fmt.Errorf("missing, duplicate or invalid permission metadata on %s", v.FullName())
		}
		p := pb.Permission(v.Number())
		r.info[p] = info
		r.byKey[info.Key] = p
	}
	var err error
	protoregistry.GlobalFiles.RangeFiles(func(f protoreflect.FileDescriptor) bool {
		if strings.HasPrefix(string(f.Package()), "querylane.console.") {
			err = r.addFile(f)
		}
		return err == nil
	})
	if err != nil {
		return nil, err
	}
	if len(r.methods) == 0 {
		return nil, errors.New("no console RPCs registered")
	}
	return r, nil
}

func (r *registry) addFile(f protoreflect.FileDescriptor) error {
	services := f.Services()
	for i := range services.Len() {
		svc := services.Get(i)
		methods := svc.Methods()
		for j := range methods.Len() {
			m := methods.Get(j)
			rule, _ := proto.GetExtension(m.Options(), pb.E_Authz).(*pb.MethodAuthz)
			if !rule.GetPublic() && r.info[rule.GetPermission()] == nil {
				return fmt.Errorf("missing or invalid authorization requirement on %s", m.FullName())
			}
			r.methods["/"+string(svc.FullName())+"/"+string(m.Name())] = rule
		}
	}
	return nil
}
