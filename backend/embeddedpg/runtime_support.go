package embeddedpg

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
)

// ErrRuntimeUnsupported reports that this machine cannot run the downloaded
// PostgreSQL binaries, for example inside the distroless container image.
var ErrRuntimeUnsupported = errors.New("embedded PostgreSQL is not supported in this environment")

const shellPath = "/bin/sh"

var glibcLoaderPatterns = []string{
	"/lib/ld-linux*.so*",
	"/lib64/ld-linux*.so*",
	"/lib/*-linux-gnu/ld-linux*.so*",
}

// CheckRuntime reports whether embedded PostgreSQL can run here. initdb and
// pg_ctl start postgres through /bin/sh, and the Linux binaries are linked
// against glibc, so a shell-less or musl/static root filesystem (distroless,
// scratch, Alpine) cannot run them. Checking up front lets the setup wizard
// hide the option instead of failing halfway through initdb.
func CheckRuntime() error {
	return checkRuntime(runtime.GOOS, shellPath, glibcLoaderPatterns)
}

func checkRuntime(goos, shell string, loaderPatterns []string) error {
	if goos == "windows" {
		return nil
	}

	if _, err := os.Stat(shell); err != nil {
		return fmt.Errorf("%w: %s is missing (use an external PostgreSQL via QUERYLANE_DATABASE_DSN)", ErrRuntimeUnsupported, shell)
	}

	if goos != "linux" {
		return nil
	}

	for _, pattern := range loaderPatterns {
		if matches, _ := filepath.Glob(pattern); len(matches) > 0 {
			return nil
		}
	}

	return fmt.Errorf("%w: no glibc dynamic loader found (use an external PostgreSQL via QUERYLANE_DATABASE_DSN)", ErrRuntimeUnsupported)
}
