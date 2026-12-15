"use client";

import type { GrantsView } from "@/components/console-pages/role/detail/role-detail-search";
import { GrantsEmptyState } from "@/components/console-pages/role/grants/drilldown-chrome";
import type { SchemaGrantGroup } from "@/components/console-pages/role/grants/model/schema-index";
import {
  SchemaListRow,
  SectionHead,
} from "@/components/console-pages/role/grants/overview-rows";

const DirectGrantSchemaScope = ({
  grantsPartial,
  schemaCount,
}: {
  grantsPartial: boolean;
  schemaCount: number;
}) => {
  if (schemaCount === 0) {
    return null;
  }

  if (grantsPartial) {
    return <> across available schemas</>;
  }

  return (
    <>
      {" "}
      across{" "}
      <strong className="font-medium text-foreground">
        {schemaCount.toLocaleString()}
      </strong>{" "}
      schema{schemaCount === 1 ? "" : "s"}
    </>
  );
};

const DirectGrantsLede = ({
  grantsPartial,
  schemaCount,
  totalDirect,
}: {
  grantsPartial: boolean;
  schemaCount: number;
  totalDirect: number;
}) => {
  if (totalDirect === 0) {
    return grantsPartial
      ? "No direct grants are shown in the available results."
      : "No direct grants in this database.";
  }

  return (
    <>
      <strong className="font-medium text-foreground">
        {totalDirect.toLocaleString()}
      </strong>{" "}
      {grantsPartial ? "available direct grant" : "direct grant"}
      {totalDirect === 1 ? "" : "s"}
      <DirectGrantSchemaScope
        grantsPartial={grantsPartial}
        schemaCount={schemaCount}
      />
      {grantsPartial ? (
        <span className="font-medium text-foreground"> · Partial</span>
      ) : null}
      .
    </>
  );
};

const DirectGrantsSection = ({
  databaseName,
  grantsPartial,
  indirectPaths,
  onNavigate,
  schemaIndex,
  totalDirect,
}: {
  databaseName: string | undefined;
  grantsPartial: boolean;
  indirectPaths: number;
  onNavigate: (next: GrantsView) => void;
  schemaIndex: SchemaGrantGroup[];
  totalDirect: number;
}) => {
  if (schemaIndex.length > 0) {
    const schemaCount = schemaIndex.filter((group) => !group.database).length;

    return (
      <section className="flex flex-col gap-3">
        <SectionHead
          count={totalDirect}
          hint={
            grantsPartial
              ? "Available schemas"
              : `${schemaCount} schema${schemaCount === 1 ? "" : "s"}`
          }
          partial={grantsPartial}
          title="Direct grants"
        />
        <div className="overflow-hidden rounded-md border border-border">
          {schemaIndex.map((group) => (
            <SchemaListRow
              databaseName={databaseName}
              group={group}
              key={group.database ? "__database" : group.schema}
              onNavigate={onNavigate}
              partial={grantsPartial}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <GrantsEmptyState
      title={
        grantsPartial
          ? "Direct grant results are incomplete"
          : "No direct grants"
      }
    >
      {grantsPartial ? (
        "No direct grants are shown in the available results."
      ) : (
        <>
          This role has no explicit{" "}
          <span className="font-mono text-foreground/80">GRANT</span>s on{" "}
          <span className="font-mono text-foreground/80">{databaseName}</span>.
          {indirectPaths > 0
            ? " It may still be reachable via the indirect paths below."
            : ""}
        </>
      )}
    </GrantsEmptyState>
  );
};

export { DirectGrantsLede, DirectGrantsSection };
