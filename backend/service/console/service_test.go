package console

import (
	"context"
	"runtime/debug"
	"testing"

	"connectrpc.com/connect"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	v1alpha1 "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
)

func TestGetConsoleConfigReportsReleaseVersion(t *testing.T) { //nolint:paralleltest // overrides build-time metadata
	if !testing.Short() {
		t.Skip("unit test: run with -short")
	}

	previous := Version
	Version = "1.2.3"
	t.Cleanup(func() { Version = previous })

	svc := NewService(t.Context(), nil, false, "")
	res, err := svc.GetConsoleConfig(t.Context(), connect.NewRequest(&v1alpha1.GetConsoleConfigRequest{}))
	require.NoError(t, err)
	assert.Equal(t, "1.2.3", res.Msg.GetBuildInfo().GetVersion())
}

func TestExtractBuildInfoVersionPrecedence(t *testing.T) { //nolint:paralleltest // overrides build-time metadata
	if !testing.Short() {
		t.Skip("unit test: run with -short")
	}

	previous := Version
	t.Cleanup(func() { Version = previous })

	Version = "dev"
	assert.Equal(t, "dev", extractBuildInfo(t.Context(), nil).GetVersion())
	assert.Equal(t, "dev", extractBuildInfo(t.Context(), &debug.BuildInfo{
		Main: debug.Module{Version: "(devel)"},
	}).GetVersion())
	assert.Equal(t, "v0.2.0", extractBuildInfo(t.Context(), &debug.BuildInfo{
		Main: debug.Module{Version: "v0.2.0"},
	}).GetVersion())

	Version = "0.2.0"
	assert.Equal(t, "0.2.0", extractBuildInfo(t.Context(), &debug.BuildInfo{
		Main: debug.Module{Version: "v0.1.0"},
	}).GetVersion())
}

func TestGetConsoleConfigIncludesInstanceManagementDetails(t *testing.T) {
	t.Parallel()

	if !testing.Short() {
		t.Skip("unit test: run with -short")
	}

	tests := []struct {
		name                   string
		configManagedInstances bool
		configFilePath         string
		wantMode               v1alpha1.InstanceManagementMode
		wantConfigFilePath     string
	}{
		{
			name:                   "config managed instances include config path",
			configManagedInstances: true,
			configFilePath:         "/etc/querylane/config.yaml",
			wantMode:               v1alpha1.InstanceManagementMode_INSTANCE_MANAGEMENT_MODE_CONFIG,
			wantConfigFilePath:     "/etc/querylane/config.yaml",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			svc := NewService(context.Background(), nil, tt.configManagedInstances, tt.configFilePath)

			res, err := svc.GetConsoleConfig(
				context.Background(),
				connect.NewRequest(&v1alpha1.GetConsoleConfigRequest{}),
			)
			require.NoError(t, err)

			assert.Equal(t, tt.wantMode, res.Msg.GetInstanceManagementMode())
			assert.Equal(t, tt.wantConfigFilePath, res.Msg.GetConfigFilePath())
		})
	}
}
