"use client";

import { CircleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import { Card } from "@/components/ui/querylane/content/card/card";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import type { Status } from "@/protogen/google/rpc/status_pb";

const CardShell = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <Card className={className} presentation="flush">
    {children}
  </Card>
);

const MetricUnavailableNotice = ({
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
}) => (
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

export { CardShell, MetricUnavailableNotice };
