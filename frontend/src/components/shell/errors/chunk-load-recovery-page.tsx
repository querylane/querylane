"use client";

import { RefreshCcw } from "lucide-react";
import { useEffect } from "react";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/querylane-ui/content/card/card";
import {
  CardDescription,
  CardHeader,
} from "@/components/querylane-ui/content/card/heading";
import { Button } from "@/components/ui/buttons/button";
import {
  canReloadChunk,
  reloadPage,
  reserveChunkLoadReloadAttempt,
} from "@/lib/chunk-load-recovery";
import { cn } from "@/lib/utils";

interface ChunkLoadRecoveryPageProps {
  containerClassName?: string | undefined;
  error: unknown;
}

export function ChunkLoadRecoveryPage({
  containerClassName,
  error,
}: ChunkLoadRecoveryPageProps) {
  const autoReloading = canReloadChunk(error);

  useEffect(() => {
    if (autoReloading && reserveChunkLoadReloadAttempt(error)) {
      reloadPage();
    }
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
}
