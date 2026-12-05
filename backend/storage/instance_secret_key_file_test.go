package storage

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// These tests mutate the process environment (t.Setenv), so they cannot run
// in parallel.

func TestEnsureEmbeddedInstanceSecretKeyKeepsConfiguredEnv(t *testing.T) {
	t.Setenv(instanceSecretKeyEnv, "0123456789abcdef0123456789abcdef")

	dir := t.TempDir()
	keyPath, created, err := EnsureEmbeddedInstanceSecretKey(filepath.Join(dir, "pgdata"))
	require.NoError(t, err)

	assert.Empty(t, keyPath)
	assert.False(t, created)
	assert.Equal(t, "0123456789abcdef0123456789abcdef", os.Getenv(instanceSecretKeyEnv))
	assert.NoFileExists(t, filepath.Join(dir, InstanceSecretKeyFileName), "an operator-provided key must not be shadowed by a file")
}

func TestEnsureEmbeddedInstanceSecretKeyCreatesThenReuses(t *testing.T) {
	t.Setenv(instanceSecretKeyEnv, "")

	dir := t.TempDir()
	dataPath := filepath.Join(dir, "pgdata")

	keyPath, created, err := EnsureEmbeddedInstanceSecretKey(dataPath)
	require.NoError(t, err)
	assert.True(t, created)
	assert.Equal(t, filepath.Join(dir, InstanceSecretKeyFileName), keyPath)

	info, err := os.Stat(keyPath)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), info.Mode().Perm())

	firstKey := os.Getenv(instanceSecretKeyEnv)
	require.NotEmpty(t, firstKey)

	cipher, err := newSecretCipherFromEnv()
	require.NoError(t, err, "the exported key must be usable by the instance repository")

	sealed, err := cipher.encrypt("hunter2")
	require.NoError(t, err)

	// Simulate a restart: the env is gone, the file stays.
	t.Setenv(instanceSecretKeyEnv, "")

	_, created, err = EnsureEmbeddedInstanceSecretKey(dataPath)
	require.NoError(t, err)
	assert.False(t, created)
	assert.Equal(t, firstKey, os.Getenv(instanceSecretKeyEnv), "restart must reuse the stored key")

	restarted, err := newSecretCipherFromEnv()
	require.NoError(t, err)

	plain, err := restarted.decrypt(sealed)
	require.NoError(t, err)
	assert.Equal(t, "hunter2", plain, "passwords stored before a restart must stay readable")
}

func TestEnsureEmbeddedInstanceSecretKeyRejectsCorruptFile(t *testing.T) {
	t.Setenv(instanceSecretKeyEnv, "")

	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, InstanceSecretKeyFileName), []byte("too-short\n"), 0o600))

	_, _, err := EnsureEmbeddedInstanceSecretKey(filepath.Join(dir, "pgdata"))
	require.Error(t, err)
	assert.Empty(t, os.Getenv(instanceSecretKeyEnv), "a corrupt key must not be exported")
}

func TestEnsureEmbeddedInstanceSecretKeyRequiresDataPath(t *testing.T) {
	t.Setenv(instanceSecretKeyEnv, "")

	_, _, err := EnsureEmbeddedInstanceSecretKey("")
	require.Error(t, err)
}
