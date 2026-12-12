package storage

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
)

// InstanceSecretKeyFileName is the key file written next to the embedded
// PostgreSQL data directory when QUERYLANE_INSTANCE_SECRET_KEY is unset.
const InstanceSecretKeyFileName = "instance-secret.key"

// EnsureEmbeddedInstanceSecretKey makes a local, embedded-metadata install
// able to store UI-entered instance passwords without manual key setup.
//
// When QUERYLANE_INSTANCE_SECRET_KEY is already set it does nothing and returns
// an empty path. Otherwise it loads, or creates once, a random key in
// InstanceSecretKeyFileName beside dataPath. The key stays out of the environment.
//
// The key lives beside the embedded data on purpose: the encrypted passwords
// and the key share one lifetime. External metadata databases still require
// the environment variable, because a key file lost with a container's
// filesystem would leave the surviving passwords unreadable.
func EnsureEmbeddedInstanceSecretKey(dataPath string) (string, bool, error) {
	if os.Getenv(instanceSecretKeyEnv) != "" {
		return "", false, nil
	}

	if dataPath == "" {
		return "", false, errors.New("embedded data path is empty")
	}

	keyPath := filepath.Join(filepath.Dir(filepath.Clean(dataPath)), InstanceSecretKeyFileName)

	key, created, err := loadOrCreateKeyFile(keyPath)
	if err != nil {
		return keyPath, false, err
	}

	// Validate before use so a corrupted file fails here, loudly, rather
	// than on the first password save.
	if _, err := newSecretCipher(key); err != nil {
		return keyPath, false, fmt.Errorf("instance secret key file %q: %w", keyPath, err)
	}

	return keyPath, created, nil
}

// PrepareEmbeddedInstanceSecretKey runs EnsureEmbeddedInstanceSecretKey for an
// embedded data directory and logs the outcome. Failure is not fatal:
// Querylane still runs and only refuses to store UI-entered passwords, as
// without a key. Its signature matches embeddedpg.Manager.OnStarted.
func PrepareEmbeddedInstanceSecretKey(ctx context.Context, dataPath string) {
	keyPath, created, err := EnsureEmbeddedInstanceSecretKey(dataPath)

	switch {
	case err != nil:
		slog.WarnContext(ctx, "could not prepare the instance secret key for embedded PostgreSQL; set "+instanceSecretKeyEnv+" to store instance passwords",
			slog.String("path", keyPath), slog.Any("error", err))
	case created:
		slog.InfoContext(ctx, "generated an instance secret key for embedded PostgreSQL; back it up together with the data directory",
			slog.String("path", keyPath))
	case keyPath != "":
		slog.InfoContext(ctx, "using instance secret key file", slog.String("path", keyPath))
	}
}

func loadOrCreateKeyFile(keyPath string) (string, bool, error) {
	if data, err := os.ReadFile(keyPath); err == nil {
		return strings.TrimSpace(string(data)), false, nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return "", false, fmt.Errorf("read instance secret key file: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(keyPath), 0o700); err != nil {
		return "", false, fmt.Errorf("create instance secret key directory: %w", err)
	}

	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", false, fmt.Errorf("generate instance secret key: %w", err)
	}

	key := base64.StdEncoding.EncodeToString(raw)

	// O_EXCL: if another process created the file first, use its key.
	f, err := os.OpenFile(keyPath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if errors.Is(err, fs.ErrExist) {
		return loadOrCreateKeyFile(keyPath)
	}

	if err != nil {
		return "", false, fmt.Errorf("create instance secret key file: %w", err)
	}

	if _, err := f.WriteString(key + "\n"); err != nil {
		_ = f.Close()
		_ = os.Remove(keyPath)

		return "", false, fmt.Errorf("write instance secret key file: %w", err)
	}

	if err := f.Close(); err != nil {
		_ = os.Remove(keyPath)

		return "", false, fmt.Errorf("close instance secret key file: %w", err)
	}

	return key, true, nil
}

// MetadataSecrets binds both storage consumers to the same installation key.
type MetadataSecrets struct{ cipher *secretCipher }

func LoadMetadataSecrets(dataPath string) (MetadataSecrets, error) {
	cipher, err := newSecretCipherFromEnv()
	if errors.Is(err, ErrMissingInstanceSecretKey) {
		if dataPath == "" {
			return MetadataSecrets{}, nil
		}
		key, _, readErr := loadOrCreateKeyFile(filepath.Join(filepath.Dir(filepath.Clean(dataPath)), InstanceSecretKeyFileName))
		if readErr != nil {
			return MetadataSecrets{}, readErr
		}
		cipher, err = newSecretCipher(key)
	}
	return MetadataSecrets{cipher: cipher}, err
}
