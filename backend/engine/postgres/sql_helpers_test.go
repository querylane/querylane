package postgres

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestEffectiveStatementTimeout(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, current string
		requested     time.Duration
		want          time.Duration
	}{
		{"unlimited session keeps the request", "0", 60 * time.Second, 60 * time.Second},
		{"stricter role limit wins", "15s", 60 * time.Second, 15 * time.Second},
		{"stricter request wins", "1min", 5 * time.Second, 5 * time.Second},
		{"milliseconds", "1500ms", 60 * time.Second, 1500 * time.Millisecond},
		{"bare number is milliseconds", "250", 60 * time.Second, 250 * time.Millisecond},
		{"hours", "2h", 60 * time.Second, 60 * time.Second},
		{"unparseable keeps the request", "soon", 30 * time.Second, 30 * time.Second},
		{"unknown unit keeps the request", "5parsecs", 30 * time.Second, 30 * time.Second},
		{"zero request becomes the 1ms floor", "0", 0, time.Millisecond},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			assert.Equal(t, tc.want, effectiveStatementTimeout(tc.current, tc.requested))
		})
	}
}
