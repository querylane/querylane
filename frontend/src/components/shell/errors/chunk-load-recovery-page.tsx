"use client";

import { cn } from "cn";
import { RefreshCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/buttons/button";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/querylane/content/card/card";
import {
  CardDescription,
  CardHeader,
} from "@/components/ui/querylane/content/card/heading";
import {
  canReloadChunk,
  reloadPage,
  reserveChunkLoadReloadAttempt,
} from "@/lib/chunk-load-recovery";

interface ChunkLoadRecoveryPageProps {
  containerClassName?: string | undefined;
  error: unknown;
}

export const ChunkLoadRecoveryPage = ({
  containerClassName,
  error,
}: ChunkLoadRecoveryPageProps) => {
  const [failedReload, setFailedReload] = useState<{ error: unknown } | null>(
    null
  );

  const autoReloading = failedReload?.error !== error && canReloadChunk(error);

  useEffect(() => {
    const frame = globalThis.requestAnimationFrame(() => {
      if (!autoReloading) {
        return;
      }

      if (reserveChunkLoadReloadAttempt(error)) {
        reloadPage();
      } else {
        setFailedReload({ error });
      }
    });

    return () => {
      globalThis.cancelAnimationFrame(frame);
    };
  }, [autoReloading, error]);

  return (
    <main
      className={cn(
        "flex min-h-dvh items-center justify-center bg-background p-4",
        containerClassName
      )}
    >
      <Card className="w-full max-w-xl">
        <CardHeader presentation="spacious">
          <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <RefreshCcw aria-hidden="true" className="size-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl leading-normal font-medium">
              Querylane was updated
            </h1>
            <CardDescription aria-live="polite">
              {autoReloading
                ? "Refreshing now so the latest app files load. If the page does not refresh, use the button below."
                : "Automatic refresh paused to avoid a reload loop. Use the button below to try again."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent presentation="stacked">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
            Your browser tried to open an app file from an older deployment. A
            refresh loads the newest files and keeps you on this page.
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={reloadPage} type="button">
            <RefreshCcw aria-hidden="true" className="size-4" />
            Refresh now
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
};
