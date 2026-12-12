package server

import (
	"fmt"
	"net/url"
	"strings"

	connectcors "connectrpc.com/cors"
)

// CORS config object.
type CORS struct {
	AllowedOrigins []string `koanf:"allowed_origins"`
	AllowedHeaders []string `koanf:"allowed_headers"`
	AllowedMethods []string `koanf:"allowed_methods"`
	ExposedHeaders []string `koanf:"exposed_headers"`
}

// SetDefaults for CORS configuration. Only unset fields receive defaults so
// re-running SetDefaults (e.g. before persisting a config built from the
// live configuration) never clobbers explicit customization.
// This method is called internally by the HTTP SetDefaults method.
func (c *CORS) SetDefaults() {
	if c.AllowedMethods == nil {
		c.AllowedMethods = connectcors.AllowedMethods()
	}

	if c.AllowedHeaders == nil {
		c.AllowedHeaders = append(
			connectcors.AllowedHeaders(),
			"authorization",
		)
	}

	if c.ExposedHeaders == nil {
		c.ExposedHeaders = connectcors.ExposedHeaders()
	}
}

// Validate the provided CORS configuration object.
func (c *CORS) Validate() error {
	for _, origin := range c.AllowedOrigins {
		if !validOrigin(origin) {
			return fmt.Errorf("invalid CORS origin %q, use an exact HTTP(S) origin", origin)
		}
	}

	return nil
}

func validOrigin(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != "" && raw == u.Scheme+"://"+u.Host && !strings.Contains(raw, "*")
}
