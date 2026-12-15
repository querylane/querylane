"use client";

import { Clock } from "lucide-react";
import { Fragment } from "react";
import {
  ContentHead,
  GrantsEmptyState,
} from "@/components/console-pages/role/grants/drilldown-chrome";
import type { DefaultPrivilegeRule } from "@/components/console-pages/role/grants/model/default-privileges";
import { DEFAULT_PRIV_OBJECT_LABEL } from "@/components/console-pages/role/grants/model/default-privileges";
import { AbbrPill } from "@/components/console-pages/role/grants/role-grants-pills";

const DefaultsBody = ({
  partial,
  rules,
}: {
  partial: boolean;
  rules: DefaultPrivilegeRule[];
}) => {
  if (rules.length === 0) {
    return (
      <GrantsEmptyState
        title={partial ? "Default privilege results are incomplete" : undefined}
      >
        {partial ? (
          "No default privileges are shown in the available results."
        ) : (
          <>
            No{" "}
            <span className="font-mono text-foreground/80">
              ALTER DEFAULT PRIVILEGES
            </span>{" "}
            rules apply to this role.
          </>
        )}
      </GrantsEmptyState>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-border">
      {rules.map((rule) => (
        <div
          className="grid grid-cols-[1fr_auto] items-center gap-4 border-border px-4 py-3 text-sm not-first:border-t"
          key={rule.key}
        >
          <span className="leading-relaxed">
            <span className="text-muted-foreground">When </span>
            <span className="font-mono text-(length:--text-label-lg) text-foreground/85">
              {rule.creatorRoleName}
            </span>
            <span className="text-muted-foreground"> creates new </span>
            <strong className="font-medium">
              {DEFAULT_PRIV_OBJECT_LABEL[rule.objectType]}
            </strong>
            <span className="text-muted-foreground"> in </span>
            <span className="font-mono text-(length:--text-label-lg) text-foreground/85">
              {rule.schemaName || "any schema"}
            </span>
            <span className="text-muted-foreground"> → grant </span>
            {rule.privileges.map((privilege, index) => (
              <Fragment key={privilege.name}>
                <strong className="font-medium">{privilege.name}</strong>
                {index < rule.privileges.length - 1 ? (
                  <span className="text-muted-foreground">, </span>
                ) : null}
              </Fragment>
            ))}
            <span className="text-muted-foreground"> to this role.</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {rule.privileges.map((privilege) => (
              <AbbrPill
                grantable={privilege.grantable}
                key={privilege.name}
                name={privilege.name}
                state="held"
              />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
};

const DefaultsDrillView = ({
  partial,
  rules,
}: {
  partial: boolean;
  rules: DefaultPrivilegeRule[];
}) => (
  <div className="flex flex-col">
    <ContentHead
      count={rules.length}
      countUnit="rule"
      icon={Clock}
      iconClassName="text-permission-600 dark:text-permission-300"
      partial={partial}
      title="Default privileges"
    />
    <div className="-mt-3.5 pb-3.5 text-xs text-muted-foreground">
      <span className="font-mono text-foreground/75">
        ALTER DEFAULT PRIVILEGES
      </span>{" "}
      rules that grant privileges on objects that don&apos;t exist yet.
    </div>
    <DefaultsBody partial={partial} rules={rules} />
  </div>
);

export { DefaultsDrillView };
