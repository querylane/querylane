import type { OtherDatabaseObject } from "@/components/console-pages/database/objects/database-object-categories";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Extension } from "@/protogen/querylane/console/v1alpha1/extension_pb";

const ROUTINE_SIGNATURE_RE = /^(?<capture1>[^(]+)(?<capture2>\(.*\))$/u;
const QUALIFIED_NAME_RE = /^(?<capture1>[^.]+)\.(?<capture2>.+)$/u;

const splitQualifiedName = (name: string) => {
  const match = QUALIFIED_NAME_RE.exec(name);

  if (!match) {
    return { rest: name, schema: "" } satisfies {
      rest: string;
      schema: string;
    };
  }

  return { rest: match[2] ?? name, schema: match[1] ?? "" } satisfies {
    rest: string;
    schema: string;
  };
};

const ObjectName = ({ name }: { name: string }) => {
  const { rest, schema } = splitQualifiedName(name);

  return (
    <>
      {schema ? <span className="text-muted-foreground">{schema}.</span> : null}
      <span className="font-medium text-foreground">{rest}</span>
    </>
  );
};

const ObjectRowShell = ({
  children,
  tag,
}: {
  children: React.ReactNode;
  tag: React.ReactNode;
}) => (
  <div className="-mx-2 flex min-h-9 items-center justify-between gap-4 rounded-lg px-2">
    <code className="min-w-0 truncate font-mono text-(length:--text-caption)">
      {children}
    </code>
    {tag}
  </div>
);

const UppercaseTag = ({ children }: { children: React.ReactNode }) => (
  <span className="shrink-0 tracking-wide text-(length:--text-micro) text-muted-foreground uppercase">
    {children}
  </span>
);

const RoutineRow = ({ object }: { object: OtherDatabaseObject }) => {
  const signature = ROUTINE_SIGNATURE_RE.exec(object.name);
  const qualifiedName = signature?.[1] ?? object.name;
  const args = signature?.[2] ?? "";
  const summaryParts = object.summary.split(" · ").filter(Boolean);
  const hasReturnType = object.badge !== "PROCEDURE" && summaryParts.length > 1;
  const returnType = hasReturnType ? summaryParts[0] : null;
  const meta = hasReturnType ? summaryParts.slice(1) : summaryParts;

  return (
    <ObjectRowShell tag={<UppercaseTag>{meta.join(" · ")}</UppercaseTag>}>
      <ObjectName name={qualifiedName} />
      <span className="text-muted-foreground">{args}</span>
      {isNonEmptyString(returnType) ? (
        <span className="text-muted-foreground"> → {returnType}</span>
      ) : null}
    </ObjectRowShell>
  );
};

const SequenceRow = ({ object }: { object: OtherDatabaseObject }) => {
  const lastValue = object.summary.split(" · ")[0] ?? "";

  return (
    <ObjectRowShell
      tag={
        <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
          {lastValue}
        </span>
      }
    >
      <ObjectName name={object.name} />
    </ObjectRowShell>
  );
};

const SummaryRow = ({ object }: { object: OtherDatabaseObject }) => (
  <ObjectRowShell tag={<UppercaseTag>{object.badge}</UppercaseTag>}>
    <ObjectName name={object.name} />
    {object.summary ? (
      <span className="text-muted-foreground"> — {object.summary}</span>
    ) : null}
  </ObjectRowShell>
);

const CronRow = ({ object }: { object: OtherDatabaseObject }) => {
  const schedule = object.summary.split(" · ")[0] ?? "";

  return (
    <ObjectRowShell
      tag={
        <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
          {schedule}
        </span>
      }
    >
      <ObjectName name={object.name} />
      {object.detail ? (
        <span className="text-muted-foreground"> — {object.detail}</span>
      ) : null}
    </ObjectRowShell>
  );
};

const ObjectRow = ({ object }: { object: OtherDatabaseObject }) => {
  if (object.category === "routines") {
    return <RoutineRow object={object} />;
  }

  if (object.category === "sequences") {
    return <SequenceRow object={object} />;
  }

  if (object.category === "cronJobs") {
    return <CronRow object={object} />;
  }

  return <SummaryRow object={object} />;
};

const ExtensionRow = ({ extension }: { extension: Extension }) => (
  <div
    className="-mx-2 flex min-h-9 items-center justify-between gap-3 rounded-lg px-2"
    title={extension.comment}
  >
    <code className="min-w-0 truncate font-mono font-medium text-(length:--text-caption) text-foreground">
      {extension.displayName}
    </code>
    <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
      {extension.installedVersion}
    </span>
  </div>
);

export { ExtensionRow, ObjectRow };
