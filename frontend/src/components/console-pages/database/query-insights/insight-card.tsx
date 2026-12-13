"use client";

import { CircleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/querylane-ui/content/card/card";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/querylane-ui/feedback/alert";
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import type { Status } from "@/protogen/google/rpc/status_pb";

function CardShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className} presentation="flush">
      {children}
    </Card>
  );
}

function MetricUnavailableNotice({
  fallback,
  onRetry,
  retryLabel,
  status,
  title,
}: {
  fallback: string;
  onRetry: () => Promise<unknown>;
  retryLabel: string;
  status: Status | undefined;
  title: string;
}) {
  return (
    <Alert
      className="m-5 w-auto"
      presentation={status ? "insights-error" : "insights"}
      variant={status ? "destructive" : "default"}
    >
      {status ? <CircleExclamationPoint aria-hidden="true" /> : null}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{(status?.message ?? "") || fallback}</AlertDescription>
      <AlertAction className="static col-span-full mt-2 justify-self-start">
        <RetryActionButton
          label={retryLabel}
          onRetry={onRetry}
          size="default"
          variant="outline"
        />
      </AlertAction>
    </Alert>
  );
}

export { CardShell, MetricUnavailableNotice };
