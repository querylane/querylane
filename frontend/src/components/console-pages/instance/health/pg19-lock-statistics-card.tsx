import { timestampDate } from "@bufbuild/protobuf/wkt";
import { LockKeyhole } from "lucide-react";
import { observationAvailabilityLabel } from "@/components/console-pages/instance/health/pg19-observation";
import { Badge } from "@/components/ui/querylane/content/badge";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/querylane/content/card/heading";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/querylane/tables/cells";
import {
  Table,
  TableBody,
  TableHeader,
} from "@/components/ui/querylane/tables/table";
import { formatInsightMs } from "@/lib/query/insights";
import type {
  LockStatistics,
  LockTypeStatistics,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ObservationAvailability } from "@/protogen/querylane/console/v1alpha1/observation_pb";

const formatLockStatisticsReset = (
  reset: LockTypeStatistics["statsResetAt"]
) => {
  if (!reset) {
    return "Unknown";
  }

  try {
    const date = timestampDate(reset);

    return Number.isFinite(date.getTime()) ? date.toLocaleString() : "Unknown";
  } catch {
    return "Unknown";
  }
};

const LockStatisticsTable = ({ rows }: { rows: LockTypeStatistics[] }) => {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No lock counters were returned.
      </p>
    );
  }

  return (
    <Table aria-label="Cumulative lock statistics by type">
      <TableHeader>
        <TableRow>
          <TableHead>Lock type</TableHead>
          <TableHead className="text-right">Completed waits</TableHead>
          <TableHead className="text-right">Wait time</TableHead>
          <TableHead className="text-right">
            Fast-path capacity misses
          </TableHead>
          <TableHead>Statistics reset</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.lockType} presentation="static">
            <TableCell presentation="identifier">{row.lockType}</TableCell>
            <TableCell className="text-right" presentation="numeric">
              {row.waits.toLocaleString()}
            </TableCell>
            <TableCell className="text-right" presentation="numeric">
              {formatInsightMs(row.waitTimeMs)}
            </TableCell>
            <TableCell className="text-right" presentation="numeric">
              {row.fastpathExceeded.toLocaleString()}
            </TableCell>
            <TableCell presentation="muted-small">
              {formatLockStatisticsReset(row.statsResetAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const Pg19LockStatisticsCard = ({
  statistics,
}: {
  statistics: LockStatistics | undefined;
}) => {
  if (
    !statistics ||
    statistics.availability === ObservationAvailability.UNSUPPORTED
  ) {
    return null;
  }

  const available =
    statistics.availability === ObservationAvailability.AVAILABLE;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center" presentation="icon">
          <LockKeyhole aria-hidden="true" className="size-4" />
          Cumulative lock statistics
          {available ? null : (
            <Badge variant="outline">
              {observationAvailabilityLabel(statistics.availability)}
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Instance-wide counters since each statistics reset, not current
          blockers. Waits count successful lock acquisitions after waiting
          longer than deadlock_timeout.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {available ? (
          <LockStatisticsTable rows={statistics.byType} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {statistics.summary.trim() ||
              "Lock statistics could not be observed. No zero counts have been assumed."}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export { Pg19LockStatisticsCard };
