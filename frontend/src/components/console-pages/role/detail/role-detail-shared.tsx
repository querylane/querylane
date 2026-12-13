"use client";

import { Link } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  TriangleExclamationPoint,
  UserRound,
  Users,
} from "lucide-react";
import { SectionCard } from "@/components/console-pages/layout/console-layout";
import type { RelatedRole } from "@/components/console-pages/role/detail/related-roles";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import {
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/querylane-ui/content/item/content";
import {
  Item,
  ItemGroup,
  ItemMedia,
} from "@/components/querylane-ui/content/item/item";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { Badge } from "@/components/ui/content/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { isNonEmptyString } from "@/lib/value-guards";

function KpiCard({
  label,
  sub,
  value,
}: {
  label: string;
  sub?: string | undefined;
  value: React.ReactNode;
}) {
  return (
    <Card presentation="bordered" size="sm">
      <CardContent className="flex flex-col" presentation="summary">
        <div className="flex items-center gap-1.5 text-xs tracking-wide text-muted-foreground uppercase">
          {label}
        </div>
        <div className="text-lg font-semibold tabular-nums">{value}</div>
        {isNonEmptyString(sub) ? (
          <div className="text-xs text-muted-foreground">{sub}</div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RolePartialAccessAlert({ databaseName }: { databaseName: string }) {
  return (
    <Alert role="status">
      <TriangleExclamationPoint aria-hidden="true" className="size-4" />
      <AlertTitle>Some access data is not shown</AlertTitle>
      <AlertDescription>
        One or more access categories for {databaseName} exceed the 1,000-result
        limit. Counts and relationships may be incomplete.
      </AlertDescription>
    </Alert>
  );
}

function AccessItem({
  instanceId,
  related,
}: {
  instanceId: string;
  related: RelatedRole;
}) {
  return (
    <Item
      presentation="interactive"
      render={
        <Link
          params={{ instanceId, roleId: related.roleId }}
          to="/instances/$instanceId/roles/$roleId"
        />
      }
      size="sm"
      variant="outline"
    >
      <ItemMedia variant="icon">
        <Users className="text-muted-foreground" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="break-all" presentation="identifier">
          {related.roleName}
        </ItemTitle>
        {related.options.length > 0 || isNonEmptyString(related.grantor) ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {related.options.map((option) => (
              <Badge key={option.key} variant="secondary">
                {option.label}
              </Badge>
            ))}
            {isNonEmptyString(related.grantor) ? (
              <span>by {related.grantor}</span>
            ) : null}
          </div>
        ) : null}
      </ItemContent>
      <ItemActions>
        <ChevronRight className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}

function AccessCard({
  description,
  emptyHint,
  instanceId,
  roles,
  title,
}: {
  description: string;
  emptyHint: string;
  instanceId: string;
  roles: RelatedRole[];
  title: string;
}) {
  return (
    <SectionCard description={description} title={title}>
      {roles.length === 0 ? (
        <EmptyStatePanel
          className="min-h-24"
          icon={UserRound}
          presentation="panel-compact"
        >
          {emptyHint}
        </EmptyStatePanel>
      ) : (
        <ItemGroup>
          {roles.map((related) => (
            <AccessItem
              instanceId={instanceId}
              key={related.roleId}
              related={related}
            />
          ))}
        </ItemGroup>
      )}
    </SectionCard>
  );
}

function RoleNotFound({ instanceId }: { instanceId: string }) {
  return (
    <div className="flex flex-col gap-6">
      <Link
        className="inline-flex w-fit flex-row items-center gap-1 text-sm leading-none text-muted-foreground hover:text-foreground"
        params={{ instanceId }}
        search={{}}
        to="/instances/$instanceId/roles"
      >
        <ChevronLeft className="size-4 shrink-0" />
        <span>All roles</span>
      </Link>
      <EmptyState
        description="This role is no longer available on the instance."
        icon={Users}
        title="Role not found"
      />
    </div>
  );
}

export {
  AccessCard,
  AccessItem,
  KpiCard,
  RoleNotFound,
  RolePartialAccessAlert,
};
