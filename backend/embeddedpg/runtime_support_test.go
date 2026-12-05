package embeddedpg

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestCheckRuntime(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	shell := filepath.Join(dir, "sh")
	require.NoError(t, os.WriteFile(shell, nil, 0o600))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "ld-linux-aarch64.so.1"), nil, 0o600))

	loader := []string{filepath.Join(dir, "ld-linux*.so*")}
	noLoader := []string{filepath.Join(dir, "nope*.so")}
	noShell := filepath.Join(dir, "missing-sh")

	tests := []struct {
		name    string
		goos    string
		shell   string
		loaders []string
		wantErr bool
	}{
		{name: "linux with shell and glibc", goos: "linux", shell: shell, loaders: loader},
		{name: "linux without shell (distroless)", goos: "linux", shell: noShell, loaders: loader, wantErr: true},
		{name: "linux without glibc loader (musl/static)", goos: "linux", shell: shell, loaders: noLoader, wantErr: true},
		{name: "darwin needs only a shell", goos: "darwin", shell: shell, loaders: noLoader},
		{name: "darwin without shell", goos: "darwin", shell: noShell, loaders: noLoader, wantErr: true},
		{name: "windows is not probed", goos: "windows", shell: noShell, loaders: noLoader},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			err := checkRuntime(tt.goos, tt.shell, tt.loaders)
			if tt.wantErr {
				require.ErrorIs(t, err, ErrRuntimeUnsupported)

				return
			}

			assert.NoError(t, err)
		})
	}
}
