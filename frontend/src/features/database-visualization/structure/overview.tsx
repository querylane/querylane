import {
  CircleExclamationPoint,
  Columns3,
  Eye,
  GitBranch,
  Layers,
} from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import { isNonEmptyString } from "@/lib/value-guards";
import type { StructureMapSummary } from "../structure-map-model";

const StatCard = ({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Layers;
  label: string;
  value: number;
}) => (
  <Card>
    <CardContent className="flex items-center" presentation="canvas">
      <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-4" />
      </div>
      <div>
        <p className="text-xs tracking-wider text-muted-foreground uppercase">
          {label}
        </p>
        <p className="text-lg font-semibold tabular-nums">{value}</p>
      </div>
    </CardContent>
  </Card>
);

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "An unknown error occurred.";

const StructureMapOverview = ({
  databaseLabel,
  error,
  focusedResourceLabel,
  summary,
  truncatedReason,
}: {
  databaseLabel: string;
  error: unknown;
  focusedResourceLabel: string | null;
  summary: StructureMapSummary;
  truncatedReason: string | null;
}) => (
  <>
    <header className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Database map</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {isNonEmptyString(focusedResourceLabel)
            ? `Focused on ${focusedResourceLabel}. Load the full map to see every schema object for ${databaseLabel}.`
            : `Visualizes schemas, tables, columns, keys, indexes, triggers, policies, and foreign key relationships for ${databaseLabel}.`}
        </p>
      </div>
    </header>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard icon={Layers} label="Schemas" value={summary.schemaCount} />
      <StatCard icon={Columns3} label="Tables" value={summary.tableCount} />
      <StatCard icon={Eye} label="Views" value={summary.viewCount} />
      <StatCard
        icon={GitBranch}
        label="Foreign keys"
        value={summary.foreignKeyCount}
      />
      <StatCard
        icon={CircleExclamationPoint}
        label="Policies"
        value={summary.policyCount}
      />
    </div>

    {error !== null && error !== undefined ? (
      <Alert variant="destructive">
        <CircleExclamationPoint className="size-4" />
        <AlertTitle>Map data failed to load</AlertTitle>
        <AlertDescription>{errorMessage(error)}</AlertDescription>
      </Alert>
    ) : null}
    {isNonEmptyString(truncatedReason) ? (
      <Alert>
        <CircleExclamationPoint className="size-4" />
        <AlertTitle>Partial map</AlertTitle>
        <AlertDescription>{truncatedReason}</AlertDescription>
      </Alert>
    ) : null}
  </>
);

export { StructureMapOverview };
