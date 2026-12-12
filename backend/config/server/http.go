package server

import (
	"errors"
	"fmt"
	"math"
	"net/netip"
)

// DefaultHTTPHost is the listen address used when none is configured.
const DefaultHTTPHost = "127.0.0.1"

// HTTP represents the configuration for the web server.
type HTTP struct {
	PublicOrigins  []string `koanf:"public_origins"`
	TrustedProxies []string `koanf:"trusted_proxies"`

	Host string `koanf:"host"`
	Port int    `koanf:"port"`

	// AccessLog is a pointer so SetDefaults can distinguish "unset" (default
	// to enabled) from an explicit false — a plain bool would let defaulting
	// clobber an explicit access_log: false. Read it via AccessLogEnabled.
	AccessLog *bool `koanf:"access_log"`
	CORS      CORS  `koanf:"cors"`
}

// SetDefaults sets default values for the server configuration.
// This method is available for programmatic configuration setup.
func (s *HTTP) SetDefaults() {
	// Loopback by default: Querylane has no built-in authentication, so a
	// bare binary must not expose itself to the network. Container images and
	// the Helm chart opt in to 0.0.0.0 explicitly.
	if s.Host == "" {
		s.Host = DefaultHTTPHost
	}

	if s.Port == 0 {
		s.Port = 8080
	}

	if s.AccessLog == nil {
		enabled := true
		s.AccessLog = &enabled
	}

	s.CORS.SetDefaults()
}

// AccessLogEnabled reports whether access logging is enabled. An unset value
// behaves as enabled (the default).
func (s *HTTP) AccessLogEnabled() bool {
	return s.AccessLog == nil || *s.AccessLog
}

// Validate provided server config.
func (s *HTTP) Validate() error {
	if s.Host == "" {
		return errors.New("host is required")
	}

	if s.Port <= 0 || s.Port > math.MaxUint16 {
		return errors.New("port is out of range")
	}

	for _, o := range s.PublicOrigins {
		if !validOrigin(o) {
			return fmt.Errorf("invalid public origin %q", o)
		}
	}
	for _, raw := range s.TrustedProxies {
		if _, err := netip.ParsePrefix(raw); err != nil {
			return fmt.Errorf("invalid trusted proxy CIDR %q", raw)
		}
	}
	// Older wizards persisted the wildcard even without explicit operator input.
	if len(s.CORS.AllowedOrigins) == 1 && s.CORS.AllowedOrigins[0] == "*" {
		s.CORS.AllowedOrigins = nil
	}
	return s.CORS.Validate()
}
