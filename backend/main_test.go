package main

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/querylane/querylane/backend/service/console"
)

func TestSyncBuildVersionPropagatesMainVersion(t *testing.T) { //nolint:paralleltest // mutates package-level build version
	if !testing.Short() {
		t.Skip("unit test: run with -short")
	}

	prevMainVersion := version
	prevConsoleVersion := console.Version
	t.Cleanup(func() {
		version = prevMainVersion
		console.Version = prevConsoleVersion
	})

	version = "0.2.0"
	syncBuildVersion()
	assert.Equal(t, "0.2.0", console.Version)
}
