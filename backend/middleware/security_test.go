package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	serverconfig "github.com/querylane/querylane/backend/config/server"
)

func TestSecurity(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, host, origin, peer, forwarded, wantPeer string
		want                                          int
	}{
		{"loopback", "localhost:8080", "http://localhost:8080", "", "", "", 200},
		{"ipv6", "[::1]:8080", "http://[::1]:8080", "", "", "", 200},
		{"untrusted authority", "unknown.example", "http://unknown.example", "", "", "", 403},
		{"untrusted origin", "localhost:8080", "https://other.example", "", "", "", 403},
		{"opaque origin", "127.0.0.1:8080", "null", "", "", "", 403},
		{"different port", "localhost:8080", "http://localhost:8081", "", "", "", 403},
		{"public origin", "app.example", "https://app.example", "", "", "", 200},
		{"scheme mismatch", "app.example", "http://app.example", "", "", "", 403},
		{"trusted proxy", "app.example", "", "10.0.0.2:123", "192.0.2.1", "192.0.2.1:0", 200},
		{"direct client", "app.example", "", "192.0.2.2:123", "192.0.2.1", "192.0.2.2:123", 200},
		{"ambiguous chain", "app.example", "", "10.0.0.2:123", "192.0.2.1, 192.0.2.2", "10.0.0.2:123", 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			cfg := serverconfig.Config{}
			cfg.HTTP.PublicOrigins = []string{"https://app.example"}
			cfg.HTTP.TrustedProxies = []string{"10.0.0.2/32"}
			cfg.HTTP.CORS.AllowedOrigins = []string{"*"}
			cfg.SetDefaults()
			require.NoError(t, cfg.Validate())
			req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/", nil)
			req.Host = tc.host
			req.RemoteAddr = tc.peer
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			req.Header.Set("X-Forwarded-For", tc.forwarded)
			rec := httptest.NewRecorder()
			called := false
			Chain(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
				called = true
				assert.Equal(t, tc.wantPeer, r.RemoteAddr)
			}), Security(cfg.HTTP), NewCORS(cfg)).ServeHTTP(rec, req)
			assert.Equal(t, tc.want, rec.Code)
			assert.Equal(t, tc.want == 200, called)
			assert.Equal(t, "nosniff", rec.Header().Get("X-Content-Type-Options"))
			assert.Contains(t, rec.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'")
			assert.Empty(t, rec.Header().Get("Access-Control-Allow-Origin"))
		})
	}
}

// Kubernetes probes address the pod IP and Docker/proxy checks the service
// name; neither is a public origin, so health paths must bypass Host checks.
func TestSecurityHealthProbesBypassHostCheck(t *testing.T) {
	t.Parallel()
	cfg := serverconfig.Config{}
	cfg.HTTP.Host = "0.0.0.0"
	cfg.HTTP.PublicOrigins = []string{"https://app.example"}
	cfg.SetDefaults()
	require.NoError(t, cfg.Validate())

	for _, tc := range []struct {
		name, method, path string
		want               int
	}{
		{"liveness GET", http.MethodGet, "/healthz", http.StatusNoContent},
		{"readiness GET", http.MethodGet, "/readyz", http.StatusNoContent},
		{"readiness HEAD", http.MethodHead, "/readyz", http.StatusNoContent},
		{"health POST stays checked", http.MethodPost, "/healthz", http.StatusForbidden},
		{"other path stays checked", http.MethodGet, "/", http.StatusForbidden},
		{"prefix is not a health path", http.MethodGet, "/healthz/x", http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequestWithContext(t.Context(), tc.method, tc.path, nil)
			req.Host = "10.42.0.17:8080" // pod IP, as the kubelet sends it
			rec := httptest.NewRecorder()
			Chain(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(http.StatusNoContent)
			}), Security(cfg.HTTP), NewCORS(cfg)).ServeHTTP(rec, req)
			assert.Equal(t, tc.want, rec.Code)
			assert.Equal(t, "nosniff", rec.Header().Get("X-Content-Type-Options"))
		})
	}
}
