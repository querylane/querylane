package embeddedpg

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5"

	serverconfig "github.com/querylane/querylane/backend/config/server"
)

const runtimeUser = "querylane_app"

// The key lives outside PGDATA because initdb requires an empty directory.
// A pending file lets a legacy upgrade survive a crash on either side of COMMIT.
type credentials struct {
	path    string
	admin   string
	runtime string
	pending bool
	legacy  bool
}

func loadCredentials(dataPath string) (credentials, error) {
	path := filepath.Clean(dataPath) + ".key"
	_, err := os.Stat(path)
	pending := false
	if errors.Is(err, os.ErrNotExist) {
		_, statErr := os.Stat(filepath.Join(dataPath, "PG_VERSION"))
		if statErr != nil && !errors.Is(statErr, os.ErrNotExist) {
			return credentials{}, statErr
		}
		pending = statErr == nil
		if pending {
			path += ".pending"
		}
	}
	data, created, err := readOrCreateKey(path)
	if err != nil {
		return credentials{}, err
	}
	if _, err = hex.DecodeString(string(data)); err != nil || len(data) != 64 {
		return credentials{}, errors.New("invalid embedded PostgreSQL key")
	}
	derive := func(label string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(label+":"+string(data)))) }
	return credentials{path: path, admin: derive("bootstrap"), runtime: derive("runtime"), pending: pending, legacy: pending && created}, nil
}

// Only the private bootstrap connection uses the initdb superuser. Transfer
// existing Querylane objects once so the runtime role can apply migrations.
func (m *Manager) prepareRuntime(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	cfg := serverconfig.Database{Host: "127.0.0.1", Port: m.cfg.Port, Username: dbUsername, Database: dbName, Password: m.bootstrapPassword, SSLMode: "disable"}
	conn, err := pgx.Connect(ctx, cfg.ToDSN())
	if err != nil {
		return fmt.Errorf("open embedded bootstrap connection: %w", err)
	}
	defer conn.Close(ctx)
	tx, err := conn.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // Already closed after commit.
	if _, err = tx.Exec(ctx, "SET LOCAL search_path = pg_catalog"); err != nil {
		return err
	}
	var exists bool
	if err = tx.QueryRow(ctx, "SELECT EXISTS (SELECT FROM pg_roles WHERE rolname=$1)", runtimeUser).Scan(&exists); err != nil {
		return err
	}
	if exists {
		var elevated bool
		if err = tx.QueryRow(ctx, "SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls FROM pg_roles WHERE rolname=$1", runtimeUser).Scan(&elevated); err != nil {
			return err
		}
		if elevated {
			return errors.New("embedded runtime role has administrative privileges")
		}
	}
	if !exists {
		// Both interpolated passwords are generated hexadecimal strings.
		if _, err = tx.Exec(ctx, "CREATE ROLE querylane_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '"+m.keys.runtime+"'"); err != nil {
			return fmt.Errorf("create embedded runtime role: %w", err)
		}
		if _, err = tx.Exec(ctx, `ALTER DATABASE querylane OWNER TO querylane_app;
ALTER SCHEMA public OWNER TO querylane_app;
DO $upgrade$
DECLARE obj record;
BEGIN
 FOR obj IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tableowner='querylane' LOOP
  EXECUTE format('ALTER TABLE public.%I OWNER TO querylane_app',obj.tablename);
 END LOOP;
 IF to_regtype('public.database_engine') IS NOT NULL THEN
  ALTER TYPE public.database_engine OWNER TO querylane_app;
 END IF;
 IF to_regtype('public.connection_state') IS NOT NULL THEN
  ALTER TYPE public.connection_state OWNER TO querylane_app;
 END IF;
 IF to_regprocedure('public.update_updated_at_column()') IS NOT NULL THEN
  ALTER FUNCTION public.update_updated_at_column() OWNER TO querylane_app;
 END IF;
END
$upgrade$`); err != nil {
			return fmt.Errorf("transfer embedded metadata ownership: %w", err)
		}
	}
	if m.keys.pending && m.bootstrapPassword != m.keys.admin {
		if exists {
			return errors.New("unexpected runtime role during legacy upgrade")
		}
		if _, err = tx.Exec(ctx, "ALTER ROLE querylane PASSWORD '"+m.keys.admin+"'"); err != nil {
			return fmt.Errorf("rotate embedded administrator: %w", err)
		}
	}
	if err = tx.Commit(ctx); err != nil {
		return err
	}
	m.bootstrapPassword = m.keys.admin
	if m.keys.pending {
		if err = os.Rename(m.keys.path, filepath.Clean(m.cfg.DataPath)+".key"); err != nil {
			return err
		}
		m.keys.pending = false
	}
	return nil
}

func readOrCreateKey(path string) ([]byte, bool, error) {
	data, err := os.ReadFile(path)
	if !errors.Is(err, os.ErrNotExist) {
		return data, false, err
	}
	if err = os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, false, err
	}
	key := make([]byte, 32)
	if _, err = rand.Read(key); err != nil {
		return nil, false, err
	}
	data = []byte(hex.EncodeToString(key))
	file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, false, err
	}
	_, err = file.Write(data)
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	return data, true, err
}
