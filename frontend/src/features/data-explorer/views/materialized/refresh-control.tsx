import { toast } from "@ui-sdk/react/toast";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DisabledReason } from "@/components/access/permission-gate";
import { Button } from "@/components/ui/buttons/button";
import { Spinner } from "@/components/ui/feedback/spinner";
import {
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/overlays/alert-dialog/actions";
import {
  AlertDialog,
  AlertDialogContent,
} from "@/components/ui/overlays/alert-dialog/alert-dialog";
import {
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/overlays/alert-dialog/heading";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import { usePermissions } from "@/hooks/api/console";
import { useRefreshMaterializedViewMutation } from "@/hooks/api/view/refresh";
import { handleAsyncAction, runPendingAction } from "@/lib/ui-action";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { RefreshMaterializedViewMode } from "@/protogen/querylane/console/v1alpha1/view_pb";
import type { ConcurrentRefreshReadiness } from "./readiness";

const MILLISECONDS_PER_SECOND = 1000;

const refreshErrorMessage = (error: unknown, aborted: boolean) => {
  if (aborted) {
    return "Refresh canceled.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "PostgreSQL could not refresh this materialized view.";
};

const RefreshTrigger = ({
  onOpen,
  refreshing,
}: {
  onOpen: () => void;
  refreshing: boolean;
}) => {
  const deniedReason = usePermissions().unavailableReason(
    Permission.VIEWS_REFRESH,
    "Refreshing materialized views"
  );

  return (
    <DisabledReason reason={deniedReason}>
      <Button
        disabled={refreshing || deniedReason !== undefined}
        focusableWhenDisabled={deniedReason !== undefined}
        onClick={onOpen}
        size="sm"
        type="button"
      >
        {refreshing ? <Spinner /> : <RefreshCw />}
        Refresh
        <span className="sr-only"> materialized view</span>
      </Button>
    </DisabledReason>
  );
};

const trackElapsedTime = (
  startedAt: number,
  update: (seconds: number) => void
) => {
  const timer = globalThis.setInterval(() => {
    update(Math.floor((Date.now() - startedAt) / MILLISECONDS_PER_SECOND));
  }, MILLISECONDS_PER_SECOND);

  return () => {
    globalThis.clearInterval(timer);
  };
};

const MaterializedRefreshControl = ({
  name,
  readiness,
  viewName,
}: {
  name: string;
  readiness: ConcurrentRefreshReadiness;
  viewName: string;
}) => {
  const mutation = useRefreshMaterializedViewMutation();
  const controllerRef = useRef<AbortController | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const refreshing = startedAt !== null;

  const updateRefreshElapsedTime = function updateRefreshElapsedTime() {
    return startedAt === null
      ? undefined
      : trackElapsedTime(startedAt, setElapsedSeconds);
  };

  useEffect(updateRefreshElapsedTime, [startedAt]);

  const abortRefreshOnUnmount = function abortRefreshOnUnmount() {
    return () => controllerRef.current?.abort();
  };

  useEffect(abortRefreshOnUnmount, []);

  const refresh = async (mode: RefreshMaterializedViewMode) => {
    if (controllerRef.current) {
      return;
    }

    const controller = new AbortController();

    setElapsedSeconds(0);

    setErrorMessage("");

    await runPendingAction(
      (pending) => {
        controllerRef.current = pending ? controller : null;

        setStartedAt(pending ? Date.now() : null);
      },
      async () => {
        try {
          await mutation.mutateAsync({ mode, name, signal: controller.signal });

          toast.success("Materialized view refreshed");

          setDialogOpen(false);
        } catch (error) {
          setErrorMessage(
            refreshErrorMessage(error, controller.signal.aborted)
          );
        }
      }
    );
  };

  const handleStandardRefresh = () => {
    handleAsyncAction(async () => {
      await refresh(RefreshMaterializedViewMode.STANDARD);
    })();
  };

  const handleConcurrentRefresh = () => {
    handleAsyncAction(async () => {
      await refresh(RefreshMaterializedViewMode.CONCURRENT);
    })();
  };

  const openRefreshDialog = () => {
    setErrorMessage("");

    setDialogOpen(true);
  };

  const handleRefreshDialogChange = (open: boolean) => {
    if (!refreshing) {
      setDialogOpen(open);
    }
  };

  const cancelRefresh = () => controllerRef.current?.abort();

  return (
    <>
      <RefreshTrigger onOpen={openRefreshDialog} refreshing={refreshing} />
      <AlertDialog onOpenChange={handleRefreshDialogChange} open={dialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refresh {viewName}</AlertDialogTitle>
            <AlertDialogDescription>
              A normal refresh blocks reads while PostgreSQL replaces the stored
              rows.
              {readiness === "ready"
                ? " Concurrent refresh keeps reads available and may take longer."
                : null}
              {readiness === "standard"
                ? " Concurrent refresh needs a populated view with a valid, non-partial unique index over plain columns."
                : null}
              {readiness === "checking"
                ? " Concurrent refresh readiness is still being checked."
                : null}
              {readiness === "unavailable"
                ? " Concurrent refresh readiness could not be checked."
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {refreshing ? (
            <output
              aria-label="Materialized view refresh in progress"
              className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
            >
              <Spinner />
              Refreshing… {elapsedSeconds.toLocaleString()}s
            </output>
          ) : null}
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertTitle>Refresh did not complete</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
          <AlertDialogFooter>
            {refreshing ? (
              <Button onClick={cancelRefresh} type="button" variant="outline">
                Cancel refresh
              </Button>
            ) : (
              <>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  data-agent-confirm="Replaces stored PostgreSQL rows. Ask the person to refresh this view manually."
                  onClick={handleStandardRefresh}
                  type="button"
                  variant="outline"
                >
                  Refresh normally
                </Button>
                {readiness === "ready" ? (
                  <Button
                    data-agent-confirm="Replaces stored PostgreSQL rows. Ask the person to refresh this view manually."
                    onClick={handleConcurrentRefresh}
                    type="button"
                  >
                    Refresh concurrently
                  </Button>
                ) : null}
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export { MaterializedRefreshControl };
