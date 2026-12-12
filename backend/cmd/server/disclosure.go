package server

import (
	"time"

	api "github.com/querylane/querylane/backend/protogen/querylane/console/v1alpha1"
)

const (
	demoQueryRows = 500
	demoTimeout   = 5 * time.Second
)

// Public status and aggregate views are useful even when their underlying
// configuration, diagnostics and individual sessions are private.
func (p rpcPolicy) filterResponse(body any) {
	switch m := body.(type) {
	case *api.GetConsoleConfigResponse:
		m.EffectivePermissions = p.Permissions()
		m.PublicDemo = p.cfg.DemoMode
		timeout := min(p.cfg.Limits.LiveQueries.Timeout, time.Minute)
		m.WorkbenchRowLimit = 10000
		if p.cfg.DemoMode {
			m.WorkbenchRowLimit = demoQueryRows
			timeout = min(timeout, demoTimeout)
		}
		if ms := timeout.Milliseconds(); ms > 0 && ms <= 60000 {
			m.WorkbenchTimeoutMillis = int32(ms)
		}
		if !p.Can("system.paths.read") {
			m.ConfigFilePath = ""
		}
		p.filterStatus(m.DatabaseStatus)
	case *api.GetOnboardingStateResponse:
		if !p.Can("system.paths.read") {
			m.HomePath = ""
			m.ConfigFilePath = ""
			m.EmbeddedDataPath = ""
		}
		if !p.Can("setup.manage") {
			m.AvailableMethods = nil
			m.IsHomeWritable = false
		}
		p.filterStatus(m.AppDatabaseStatus)
	case *api.ReadRowsResponse:
		if !p.Can("data.read_cell") {
			clearCellTokens(m.GetResultSet().GetRows())
		}
	case *api.ListInstancesResponse:
		for _, inst := range m.Instances {
			p.filterInstance(inst)
		}
	case *api.GetInstanceResponse:
		p.filterInstance(m.Instance)
	case *api.CreateInstanceResponse:
		p.filterInstance(m.Instance)
	case *api.UpdateInstanceResponse:
		p.filterInstance(m.Instance)
	case *api.CheckInstanceActivityResponse:
		p.filterActivity(m.Activity)
	case *api.CheckInstanceHealthResponse:
		p.filterActivity(m.GetHealth().GetConnectionActivity())
		if stats := m.GetHealth().GetStatsAccess(); stats != nil && !p.Can("instances.connection.read") {
			stats.CurrentUser = ""
		}
	case *api.GetDatabaseQueryInsightsResponse:
		if !p.Can("insights.query_text.read") {
			for _, q := range m.GetQueryInsights().GetTopQueries() {
				q.Query = ""
			}
		}
	}
	if !p.Can("diagnostics.read") {
		hideDiagnostics(body)
	}
	if msg, ok := body.(*api.ValidateQueryResponse); ok && p.cfg.DemoMode && msg.Diagnostic != nil {
		msg.Diagnostic.Message = "PostgreSQL could not validate the statement"
		msg.Diagnostic.Detail = ""
		msg.Diagnostic.Hint = ""
	}
}

func (p rpcPolicy) filterStatus(status *api.AppDatabaseStatus) {
	if status != nil && status.Error != "" && !p.Can("diagnostics.read") {
		status.Error = "metadata database unavailable"
	}
}

func (p rpcPolicy) filterInstance(inst *api.Instance) {
	if inst == nil {
		return
	}
	if !p.Can("instances.connection.read") {
		inst.Config = nil
	}
	if !p.Can("diagnostics.read") {
		inst.ConnectionError = ""
		inst.CredentialError = ""
	}
}

func (p rpcPolicy) filterActivity(activity *api.ConnectionActivityHealth) {
	if activity != nil && !p.Can("activity.sessions.read") {
		activity.Sessions = nil
	}
}

func hideDiagnostics(body any) {
	switch m := body.(type) {
	case *api.GetInstanceResponse:
		m.PartialErrors = nil
	case *api.QueryMetricsResponse:
		m.PartialErrors = nil
	case *api.GetInstanceOverviewResponse:
		m.PartialErrors = nil
	case *api.CheckInstanceActivityResponse:
		m.PartialErrors = nil
	case *api.CheckInstanceHealthResponse:
		m.PartialErrors = nil
	case *api.GetDatabaseQueryInsightsResponse:
		m.PartialErrors = nil
	case *api.ListRunnerExecutionsResponse:
		for _, r := range m.RunnerExecutions {
			r.LastError = ""
		}
	case *api.ListAdminRunnerExecutionsResponse:
		for _, r := range m.RunnerExecutions {
			r.LastError = ""
		}
	case *api.ListCatalogSyncStatesResponse:
		for _, state := range m.CatalogSyncStates {
			state.SyncError = ""
		}
	case *api.ListSchemasResponse:
		if m.SyncMetadata != nil {
			m.SyncMetadata.SyncError = ""
		}
	case *api.ListTablesResponse:
		if m.SyncMetadata != nil {
			m.SyncMetadata.SyncError = ""
		}
	case *api.GetRoleResponse:
		hideRoleDetails(m.Role)
	case *api.ListRolesResponse:
		for _, role := range m.Roles {
			hideRoleDetails(role)
		}
	case *api.ExplainQueryResponse:
		m.Notices = nil
	}
}

func hideRoleDetails(role *api.Role) {
	if role == nil {
		return
	}
	role.Comment = ""
	if role.Attributes != nil {
		role.Attributes.ConfigParameters = nil
	}
}

func clearCellTokens(rows []*api.TableResultRow) {
	for _, row := range rows {
		for _, cell := range row.Values {
			cell.FullValueToken = ""
		}
	}
}
