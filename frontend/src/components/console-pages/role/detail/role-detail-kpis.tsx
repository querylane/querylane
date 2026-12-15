"use client";

import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { KpiCard } from "@/components/console-pages/role/detail/role-detail-shared";

const PartialKpiValue = ({
  partial,
  value,
}: {
  partial: boolean;
  value: number | string;
}) => (
  <span className="flex items-baseline gap-2">
    {value}
    {partial ? (
      <span className="text-xs font-normal text-muted-foreground">Partial</span>
    ) : null}
  </span>
);

const OrdinaryRoleKpis = ({
  attributes,
  belongsTo,
  connLimitSub,
  directGrantsSub,
  grantObjects,
  grantsPartial,
  grantsReady,
  memberRows,
  ownedObjects,
  ownedPartial,
  ownedReady,
  ownedSub,
}: RoleDetailViewProps) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <KpiCard
      label="Can log in"
      sub={connLimitSub}
      value={attributes?.canLogin === true ? "Yes" : "No"}
    />
    <KpiCard
      label="Direct grants"
      sub={directGrantsSub}
      value={
        <PartialKpiValue
          partial={grantsPartial}
          value={grantsReady ? grantObjects.length : "—"}
        />
      }
    />
    <KpiCard
      label="Owns"
      sub={ownedSub}
      value={
        <PartialKpiValue
          partial={ownedPartial}
          value={ownedReady ? ownedObjects.length : "—"}
        />
      }
    />
    <KpiCard
      label="Members"
      sub={belongsTo.length > 0 ? `inherits ${belongsTo.length}` : "no parents"}
      value={memberRows.length}
    />
  </div>
);

export { OrdinaryRoleKpis };
