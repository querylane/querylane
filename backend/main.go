package main

import (
	"github.com/alecthomas/kong"

	"github.com/querylane/querylane/backend/cmd/migrate"
	"github.com/querylane/querylane/backend/cmd/server"
	"github.com/querylane/querylane/backend/config"
	"github.com/querylane/querylane/backend/service/console"
)

// version is set at build time with -ldflags "-X main.version=<version>".
var version = "dev"

type CLI struct {
	config.Globals

	Server  server.Command  `cmd:"" help:"Server operations"`
	Migrate migrate.Command `cmd:"" help:"Database migration operations"`
}

func syncBuildVersion() {
	if version != "" {
		console.Version = version
	}
}

func main() {
	syncBuildVersion()

	cli := CLI{}
	ctx := kong.Parse(&cli,
		kong.Name("querylane"),
		kong.Description("Self-hosted PostgreSQL admin UI for managing multiple servers."),
		kong.UsageOnError(),
		kong.ConfigureHelp(kong.HelpOptions{Compact: false}),
		kong.Vars{
			"version": version,
		},
	)
	err := ctx.Run(&cli.Globals)
	ctx.FatalIfErrorf(err)
}
