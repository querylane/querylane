"use client";

import { Code } from "@connectrpc/connect";
import { Database } from "lucide-react";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/content/card/heading";
import { BrandedLoadingState } from "@/components/section-feedback/branded-loading-state";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { NotFoundState } from "@/components/section-feedback/not-found-state";
import { useRetainedRetryError } from "@/components/section-feedback/use-retained-retry-error";
import { AppErrorView } from "@/components/shell/errors/error-view";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { isNonEmptyString } from "@/lib/value-guards";

interface MetadataItem {
  label: string;
  value: React.ReactNode;
}

interface SectionCardProps {
  action?: React.ReactNode | undefined;
  children: React.ReactNode;
  description?: string | undefined;
  title: string;
}

interface ResourcePageStateProps {
  area: string;
  children: React.ReactNode;
  error?: unknown;
  hasData: boolean;
  loading: boolean;
  notFoundState?: React.ReactNode | undefined;
  retry?: () => Promise<unknown> | undefined;
  title: string;
}

function PageHeader({
  description,
  eyebrow,
  title,
}: {
  description?: string | undefined;
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="max-w-full min-w-0 space-y-2">
      <p className="text-xs tracking-brand text-muted-foreground uppercase">
        {eyebrow}
      </p>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] wrap-break-word sm:text-3xl">
          {title}
        </h1>
        {isNonEmptyString(description) ? (
          <p className="max-w-3xl text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

function SectionCard({
  action,
  children,
  description,
  title,
}: SectionCardProps) {
  return (
    <Card presentation="bordered">
      <CardHeader
        className="flex flex-col items-start justify-between sm:flex-row"
        presentation="section"
      >
        <div className="min-w-0 space-y-1">
          <CardTitle>{title}</CardTitle>
          {isNonEmptyString(description) ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function MetadataCard({
  items,
  title,
}: {
  items: MetadataItem[];
  title: string;
}) {
  return (
    <Card presentation="bordered" size="sm">
      <CardHeader presentation="inset">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent presentation="inset">
        <dl className="grid gap-x-6 gap-y-2 md:grid-cols-3">
          {items.map((item) => (
            <div className="min-w-0 space-y-1" key={item.label}>
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                {item.label}
              </dt>
              <dd className="min-w-0 text-sm [overflow-wrap:anywhere] wrap-break-word">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function ResourcePageState({
  area,
  children,
  error,
  hasData,
  loading,
  notFoundState,
  retry,
  title,
}: ResourcePageStateProps) {
  const { displayedError, retry: retryRequest } = useRetainedRetryError({
    error: error ?? null,
    onRetry: retry,
  });

  if (displayedError && !hasData) {
    const uiError = normalizeAppUiError(displayedError, {
      area,
      surface: "route",
    });

    if (uiError.code === Code.NotFound) {
      return (
        notFoundState ?? <NotFoundState containerClassName="min-h-[60vh]" />
      );
    }

    return (
      <AppErrorView
        containerClassName="min-h-[60vh]"
        error={uiError}
        onRetry={retryRequest}
        retryLabel="Retry"
        variant="page"
      />
    );
  }

  if (loading && !hasData) {
    return (
      <BrandedLoadingState
        description="Fetching live metadata from the backend."
        title={title}
        variant="section"
      />
    );
  }

  if (!hasData) {
    return notFoundState ?? <NotFoundState containerClassName="min-h-[60vh]" />;
  }

  return children;
}

function InstanceNotFoundState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <EmptyState
          description="This instance is no longer available from the backend. Select another instance from the header to continue."
          icon={Database}
          title="Instance not found"
        />
      </div>
    </div>
  );
}

export {
  InstanceNotFoundState,
  MetadataCard,
  PageHeader,
  ResourcePageState,
  SectionCard,
};
