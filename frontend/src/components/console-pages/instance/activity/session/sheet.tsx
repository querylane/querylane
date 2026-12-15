import { Activity } from "lucide-react";
import type { ActivitySessionRow } from "@/components/console-pages/instance/activity/activity-view-types";
import { SessionInspector } from "@/components/console-pages/instance/activity/session/inspector";
import { EmptyState } from "@/components/section-feedback/empty-state";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/querylane/overlays/sheet/layout";
import {
  Sheet,
  SheetContent,
} from "@/components/ui/querylane/overlays/sheet/sheet";

const SessionEndedContent = ({ pid }: { pid: number }) => (
  <>
    <SheetHeader presentation="inspector">
      <SheetTitle presentation="query">Session {pid}</SheetTitle>
      <SheetDescription>
        This session is no longer visible in pg_stat_activity.
      </SheetDescription>
    </SheetHeader>
    <div className="flex min-h-0 flex-1 items-center justify-center p-4">
      <EmptyState
        description="It finished or was disconnected while this panel was open."
        icon={Activity}
        title="Session ended"
      />
    </div>
  </>
);

const SessionSheetContent = ({
  onRefresh,
  onSelectSession,
  pid,
  refreshing,
  row,
  rows,
}: {
  onRefresh: () => void;
  onSelectSession: (pid: number) => void;
  pid: number | null;
  refreshing: boolean;
  row: ActivitySessionRow | null;
  rows: ActivitySessionRow[];
}) => {
  if (pid === null) {
    return null;
  }

  if (!row) {
    return <SessionEndedContent pid={pid} />;
  }

  return (
    <SessionInspector
      onRefresh={onRefresh}
      onSelectSession={onSelectSession}
      refreshing={refreshing}
      row={row}
      rows={rows}
    />
  );
};

const ActivitySessionSheet = ({
  onRefresh,
  onSelectSession,
  refreshing,
  selectedPid,
  selectedSession,
  rows,
}: {
  onRefresh: () => void;
  onSelectSession: (pid: number | null) => void;
  refreshing: boolean;
  selectedPid: number | null;
  selectedSession: ActivitySessionRow | null;
  rows: ActivitySessionRow[];
}) => {
  const handleSessionSheetOpenChange = (open: boolean) => {
    if (!open) {
      onSelectSession(null);
    }
  };

  return (
    <Sheet
      onOpenChange={handleSessionSheetOpenChange}
      open={selectedPid !== null}
    >
      <SheetContent
        className="overflow-hidden"
        presentation="detail"
        side="right"
        width="detail"
      >
        <SessionSheetContent
          onRefresh={onRefresh}
          onSelectSession={onSelectSession}
          pid={selectedPid}
          refreshing={refreshing}
          row={selectedSession}
          rows={rows}
        />
      </SheetContent>
    </Sheet>
  );
};

export { ActivitySessionSheet };
