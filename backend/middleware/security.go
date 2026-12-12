package middleware

import (
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"slices"
	"strings"

	serverconfig "github.com/querylane/querylane/backend/config/server"
)

// Security applies before routing (including onboarding, preflights and the SPA).
func Security(cfg serverconfig.HTTP) Adapter {
	proxies := make([]netip.Prefix, 0, len(cfg.TrustedProxies))
	for _, raw := range cfg.TrustedProxies {
		if p, err := netip.ParsePrefix(raw); err == nil {
			proxies = append(proxies, p)
		}
	}
	public := map[string][]string{}
	for _, origin := range cfg.PublicOrigins {
		if u, err := url.Parse(origin); err == nil {
			key := strings.ToLower(u.Host)
			public[key] = append(public[key], origin)
		}
	}
	return func(next http.Handler) http.Handler {
		next = http.MaxBytesHandler(next, 4<<20)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
			w.Header().Set("X-Frame-Options", "DENY")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("Referrer-Policy", "no-referrer")
			// Health probes (Kubernetes kubelet, Docker, reverse-proxy checks)
			// address the pod/container IP or service name, which is never a
			// public origin. They return no data, so they skip Host validation.
			if isHealthProbe(r) {
				next.ServeHTTP(w, r)
				return
			}
			origins, known := public[strings.ToLower(r.Host)]
			if !known {
				// Loopback port forwarding can use a different local port.
				u, err := url.Parse("http://" + r.Host)
				if err != nil || u.Host != r.Host || !localHost(u.Hostname(), cfg.Host) {
					http.Error(w, "unrecognized host: add this server's external origin (for example https://querylane.example.com) to http.public_origins", http.StatusForbidden)
					return
				}
				scheme := "http://"
				if r.TLS != nil {
					scheme = "https://"
				}
				origins = []string{scheme + r.Host}
			}
			origin := r.Header.Get("Origin")
			if values := r.Header.Values("Origin"); len(values) > 0 {
				if len(values) != 1 || (!slices.Contains(origins, origin) && !slices.Contains(cfg.CORS.AllowedOrigins, origin)) {
					http.Error(w, "untrusted origin", http.StatusForbidden)
					return
				}
			} else if r.Header.Get("Sec-Fetch-Site") == "cross-site" && r.Method != http.MethodGet && r.Method != http.MethodHead {
				http.Error(w, "cross-site request denied", http.StatusForbidden)
				return
			}
			if peer, err := netip.ParseAddrPort(r.RemoteAddr); err == nil && slices.ContainsFunc(proxies, func(p netip.Prefix) bool { return p.Contains(peer.Addr().Unmap()) }) {
				// The last (nearest) hop must overwrite X-Forwarded-For with a single verified IP.
				if ips := r.Header.Values("X-Forwarded-For"); len(ips) == 1 {
					if ip, err := netip.ParseAddr(ips[0]); err == nil && ip.Zone() == "" {
						r.RemoteAddr = net.JoinHostPort(ip.Unmap().String(), "0")
					}
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

func localHost(host, listen string) bool {
	switch strings.ToLower(host) {
	case "localhost", "127.0.0.1", "::1":
		return true
	case "", "0.0.0.0", "::":
		return false
	default:
		return strings.EqualFold(host, listen)
	}
}

// HealthPaths are served without Host/Origin validation; see Security.
var HealthPaths = []string{"/healthz", "/readyz"}

func isHealthProbe(r *http.Request) bool {
	return (r.Method == http.MethodGet || r.Method == http.MethodHead) && slices.Contains(HealthPaths, r.URL.Path)
}
