package engine

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/stdlib"
)

const (
	postgresNoticeCollectorKey = "querylane.postgres.notice_collector"
	maxPostgresNotices         = 100
	maxPostgresNoticeBytes     = 4096
	truncatedNoticeSuffix      = "…"
)

// ErrPostgresNoticeCaptureUnsupported is returned when a *sql.DB is not backed
// by pgx stdlib, so Querylane cannot attach a per-request notice collector.
var ErrPostgresNoticeCaptureUnsupported = errors.New("postgres notice capture requires pgx stdlib")

// OpenPostgresDB opens a database/sql pool backed by pgx stdlib and installs
// Querylane's notice router on every physical connection. Individual requests
// opt into capture with BeginPostgresNoticeSession, so pooled connections do
// not share notices across requests. The router is always attached, but it is
// a no-op between requests. Authentication warnings are buffered once per
// physical connection and delivered to its first notice-capturing request.
func OpenPostgresDB(dsn string) (*sql.DB, error) {
	return openPostgresDBWithBudget(dsn, nil, nil)
}

func openPostgresDBWithBudget(dsn string, budget *connectionBudget, targetPolicy *TargetPolicy) (*sql.DB, error) {
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse postgres connection config: %w", err)
	}

	cfg.OnNotice = routePostgresNotice
	cfg.Tracer = commandTagTracer{}
	applyTargetPolicy(cfg, targetPolicy)

	connector := stdlib.GetConnector(*cfg, stdlib.OptionAfterConnect(func(_ context.Context, conn *pgx.Conn) error {
		// OnNotice can run during authentication, before AfterConnect.
		// Keep any bounded startup buffer already installed by the router.
		if _, ok := conn.PgConn().CustomData()[postgresNoticeCollectorKey].(*postgresNoticeSlot); !ok {
			conn.PgConn().CustomData()[postgresNoticeCollectorKey] = &postgresNoticeSlot{}
		}

		return nil
	}))
	if budget != nil {
		connector = &budgetedConnector{Connector: connector, budget: budget}
	}

	return sql.OpenDB(connector), nil
}

// PostgresNoticeSession reserves one database/sql connection and attaches a
// request-local notice collector to the underlying pgx connection.
type PostgresNoticeSession struct {
	conn      *sql.Conn
	collector *postgresNoticeCollector
}

// BeginPostgresNoticeSession reserves a pooled connection and routes PostgreSQL
// notices emitted on that connection into a request-local collector.
func BeginPostgresNoticeSession(ctx context.Context, db *sql.DB) (*PostgresNoticeSession, error) {
	conn, err := db.Conn(ctx)
	if err != nil {
		return nil, err
	}

	collector := &postgresNoticeCollector{}
	if err := installPostgresNoticeCollector(conn, collector); err != nil {
		_ = conn.Close()
		return nil, err
	}

	return &PostgresNoticeSession{
		conn:      conn,
		collector: collector,
	}, nil
}

// Conn returns the reserved database/sql connection for the request.
func (s *PostgresNoticeSession) Conn() *sql.Conn {
	return s.conn
}

// Notices returns the notices captured so far.
func (s *PostgresNoticeSession) Notices() []string {
	if s == nil || s.collector == nil {
		return nil
	}

	return s.collector.snapshot()
}

// Discard ends an ad hoc SQL request. The transaction has already rolled
// back, which reverts settings changed inside it; session-level advisory locks
// survive a rollback, so they are released here (with RESET ALL as cheap
// insurance) before the connection returns to the pool. Keeping the physical
// connection matters: PostgreSQL delivers authentication warnings once per
// connection, and reconnecting per query would repeat them on every request.
// If the reset fails, the connection is dropped instead of reused.
//
// ctx is the request context; cancellation is ignored (a client that hung up
// must not skip the reset), only its values are kept.
func (s *PostgresNoticeSession) Discard(ctx context.Context) error {
	if s == nil || s.conn == nil {
		return nil
	}

	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), sessionResetTimeout)
	defer cancel()

	if err := resetAdHocSession(ctx, s.conn); err != nil {
		dropErr := s.conn.Raw(func(any) error { return driver.ErrBadConn })
		s.conn = nil
		if errors.Is(dropErr, driver.ErrBadConn) || errors.Is(dropErr, sql.ErrConnDone) {
			return nil
		}
		return dropErr
	}

	return s.Close()
}

// sessionResetTimeout bounds the post-request reset; a hung reset drops the
// connection rather than blocking the caller.
const sessionResetTimeout = 5 * time.Second

func resetAdHocSession(ctx context.Context, conn *sql.Conn) error {
	if _, err := conn.ExecContext(ctx, "SELECT pg_catalog.pg_advisory_unlock_all()"); err != nil {
		return err
	}
	_, err := conn.ExecContext(ctx, "RESET ALL")
	return err
}

// Close detaches the collector and returns the reserved connection to the pool.
func (s *PostgresNoticeSession) Close() error {
	if s == nil || s.conn == nil {
		return nil
	}

	clearErr := clearPostgresNoticeCollector(s.conn)
	closeErr := s.conn.Close()
	s.conn = nil

	return errors.Join(clearErr, closeErr)
}

type postgresNoticeCollector struct {
	mu      sync.Mutex
	notices []string
	omitted int
}

func (c *postgresNoticeCollector) add(notice *pgconn.Notice) {
	if c == nil || notice == nil {
		return
	}

	formatted := formatPostgresNotice(notice)
	if formatted == "" {
		return
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	if len(c.notices) < maxPostgresNotices {
		c.notices = append(c.notices, formatted)
		return
	}

	c.omitted++
}

func (c *postgresNoticeCollector) snapshot() []string {
	if c == nil {
		return nil
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	notices := append([]string(nil), c.notices...)
	if c.omitted > 0 {
		notices = append(notices, fmt.Sprintf("QUERYLANE_NOTICE_TRUNCATED: %d additional database notices omitted", c.omitted))
	}

	return notices
}

func routePostgresNotice(pgConn *pgconn.PgConn, notice *pgconn.Notice) {
	if pgConn == nil {
		return
	}

	slot, ok := pgConn.CustomData()[postgresNoticeCollectorKey].(*postgresNoticeSlot)
	if !ok {
		slot = &postgresNoticeSlot{startup: &postgresNoticeCollector{}}
		pgConn.CustomData()[postgresNoticeCollectorKey] = slot
	}

	slot.add(notice)
}

type postgresNoticeSlot struct {
	mu        sync.Mutex
	collector *postgresNoticeCollector
	startup   *postgresNoticeCollector
}

func (s *postgresNoticeSlot) set(collector *postgresNoticeCollector) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if collector != nil && s.startup != nil {
		s.startup.mu.Lock()
		collector.mu.Lock()
		collector.notices = append(collector.notices, s.startup.notices...)
		collector.omitted += s.startup.omitted
		collector.mu.Unlock()
		s.startup.mu.Unlock()
		s.startup = nil
	}
	s.collector = collector
}

func (s *postgresNoticeSlot) add(notice *pgconn.Notice) {
	s.mu.Lock()
	collector := s.collector
	if collector == nil {
		collector = s.startup
	}
	s.mu.Unlock()

	if collector == nil {
		return
	}

	collector.add(notice)
}

func installPostgresNoticeCollector(conn *sql.Conn, collector *postgresNoticeCollector) error {
	return conn.Raw(func(driverConn any) error {
		postgresConn, ok := UnwrapPostgresConn(driverConn)
		if !ok {
			return ErrPostgresNoticeCaptureUnsupported
		}

		slot, ok := postgresConn.PgConn().CustomData()[postgresNoticeCollectorKey].(*postgresNoticeSlot)
		if !ok {
			return ErrPostgresNoticeCaptureUnsupported
		}

		slot.set(collector)

		return nil
	})
}

func clearPostgresNoticeCollector(conn *sql.Conn) error {
	return conn.Raw(func(driverConn any) error {
		postgresConn, ok := UnwrapPostgresConn(driverConn)
		if !ok {
			return ErrPostgresNoticeCaptureUnsupported
		}

		slot, ok := postgresConn.PgConn().CustomData()[postgresNoticeCollectorKey].(*postgresNoticeSlot)
		if !ok {
			return ErrPostgresNoticeCaptureUnsupported
		}

		slot.set(nil)

		return nil
	})
}

// UnwrapPostgresConn returns the pgx connection behind a database/sql driver
// connection handed to sql.Conn.Raw, whether it is a bare pgx stdlib
// connection or one wrapped by the engine's connection budget. Drivers use
// it for protocol-level work database/sql cannot express.
func UnwrapPostgresConn(driverConn any) (*pgx.Conn, bool) {
	switch conn := driverConn.(type) {
	case *stdlib.Conn:
		return conn.Conn(), true
	case interface{ postgresConn() *pgx.Conn }:
		return conn.postgresConn(), true
	default:
		return nil, false
	}
}

func formatPostgresNotice(notice *pgconn.Notice) string {
	message := normalizeNoticeField(notice.Message)
	if message == "" {
		message = "database notice"
	}

	severity := normalizeNoticeField(notice.SeverityUnlocalized)
	if severity == "" {
		severity = normalizeNoticeField(notice.Severity)
	}

	code := normalizeNoticeField(notice.Code)

	var headline string

	switch {
	case severity != "" && code != "":
		headline = fmt.Sprintf("%s %s: %s", severity, code, message)
	case severity != "":
		headline = fmt.Sprintf("%s: %s", severity, message)
	case code != "":
		headline = fmt.Sprintf("%s: %s", code, message)
	default:
		headline = message
	}

	return truncateNotice(strings.Join(appendNoticeFields([]string{headline}, notice), "\n"))
}

func appendNoticeFields(lines []string, notice *pgconn.Notice) []string {
	addString := func(label, value string) {
		value = normalizeNoticeField(value)
		if value != "" {
			lines = append(lines, label+": "+value)
		}
	}
	addInt32 := func(label string, value int32) {
		if value > 0 {
			lines = append(lines, label+": "+strconv.Itoa(int(value)))
		}
	}

	addString("DETAIL", notice.Detail)
	addString("HINT", notice.Hint)
	addInt32("POSITION", notice.Position)
	addString("WHERE", notice.Where)

	return lines
}

func normalizeNoticeField(value string) string {
	return strings.TrimSpace(value)
}

func truncateNotice(value string) string {
	if len(value) <= maxPostgresNoticeBytes {
		return value
	}

	cut := maxPostgresNoticeBytes - len(truncatedNoticeSuffix)
	if cut <= 0 {
		return truncatedNoticeSuffix
	}

	for cut > 0 && !utf8.RuneStart(value[cut]) {
		cut--
	}

	return strings.TrimSpace(value[:cut]) + truncatedNoticeSuffix
}
