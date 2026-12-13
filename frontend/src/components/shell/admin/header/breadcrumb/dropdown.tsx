import { ChevronsUpDown } from "lucide-react";
import React from "react";
import { Spinner } from "@/components/querylane-ui/feedback/spinner";
import {
  Command,
  CommandInput,
} from "@/components/querylane-ui/overlays/command/command";
import {
  CommandEmpty,
  CommandGroup,
  CommandList,
} from "@/components/querylane-ui/overlays/command/results";
import { OverflowAwareText } from "@/components/querylane-ui/overlays/overflow-tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/querylane-ui/overlays/popover";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { cn } from "@/lib/utils";

type BreadcrumbDropdownChildren = (close: () => void) => React.ReactNode;

function BreadcrumbDropdownList({
  children,
  close,
  emptyContent,
  emptyResourceName,
  label,
  loading,
  loadingMessage,
  showRefreshingState,
}: {
  children: BreadcrumbDropdownChildren;
  close: () => void;
  emptyContent: React.ReactNode;
  emptyResourceName: string;
  label: string;
  loading: boolean;
  loadingMessage: string | undefined;
  showRefreshingState: boolean;
}) {
  if (loading) {
    return (
      <output
        aria-live="polite"
        className="flex items-center gap-2 p-3 text-sm text-muted-foreground"
      >
        <Spinner className="size-4" />
        <span>{loadingMessage ?? `Loading ${label.toLowerCase()}…`}</span>
      </output>
    );
  }

  return (
    <>
      {showRefreshingState ? (
        <output
          aria-live="polite"
          className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"
        >
          <Spinner className="size-3.5" />
          <span>{`Refreshing ${label.toLowerCase()}…`}</span>
        </output>
      ) : null}
      <CommandEmpty presentation="flush">
        {emptyContent ?? (
          <SearchEmptyState
            className="min-h-24"
            presentation="search-header"
            resourceName={emptyResourceName}
          />
        )}
      </CommandEmpty>
      <CommandGroup>{children(close)}</CommandGroup>
    </>
  );
}

function shouldShowBreadcrumbSpinner(loading: boolean, refreshing: boolean) {
  return loading || refreshing;
}

function breadcrumbTriggerAriaLabel(label: string, value: string | null) {
  return value === null
    ? `Select ${label.toLowerCase()}`
    : `${label}: ${value}`;
}

function BreadcrumbTriggerBody({
  disabled,
  hasValue,
  loading,
  refreshing,
  triggerValue,
  valuePrefix,
}: {
  disabled: boolean;
  hasValue: boolean;
  loading: boolean;
  refreshing: boolean;
  triggerValue: string;
  valuePrefix?: React.ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {hasValue ? valuePrefix : null}
      <OverflowAwareText
        className="min-w-0"
        disabled={disabled}
        presentation={hasValue ? "breadcrumb" : "breadcrumb-empty"}
      >
        {triggerValue}
      </OverflowAwareText>
      {shouldShowBreadcrumbSpinner(loading, refreshing) ? (
        <Spinner className="size-3 shrink-0" presentation="muted" />
      ) : null}
      <ChevronsUpDown
        aria-hidden="true"
        className="size-3 shrink-0 text-muted-foreground"
      />
    </span>
  );
}

export function BreadcrumbDropdown({
  children,
  contentWidth,
  disabledReason,
  emptyContent,
  emptyResourceName,
  label,
  loading = false,
  loadingMessage,
  refreshing = false,
  triggerWidth,
  value,
  valuePrefix,
  placeholder,
}: {
  children: BreadcrumbDropdownChildren;
  contentWidth: "instance" | "database";
  disabledReason?: string | null;
  emptyContent?: React.ReactNode;
  emptyResourceName: string;
  label: string;
  loading?: boolean;
  loadingMessage?: string;
  refreshing?: boolean;
  triggerWidth?: "instance" | "database";
  value: string | null;
  valuePrefix?: React.ReactNode;
  placeholder: string;
}) {
  const [open, setOpen] = React.useState(false);
  const hasValue = value !== null;
  const disabled = Boolean(disabledReason);
  const showLoadingState = loading && !hasValue;
  const showRefreshingState = refreshing || (loading && hasValue);

  const triggerValue = showLoadingState
    ? (loadingMessage ?? `Loading ${label.toLowerCase()}…`)
    : (value ?? placeholder);

  const triggerBody = (
    <BreadcrumbTriggerBody
      disabled={disabled}
      hasValue={hasValue}
      loading={loading}
      refreshing={refreshing}
      triggerValue={triggerValue}
      valuePrefix={valuePrefix}
    />
  );

  if (disabled) {
    return (
      <Tooltip>
        <TooltipTrigger
          aria-label={breadcrumbTriggerAriaLabel(label, value)}
          render={
            <div
              className={cn(
                "flex min-w-0 cursor-not-allowed items-center gap-1.5 rounded-md px-2 py-1.5 opacity-50",
                triggerWidth === "instance"
                  ? "max-w-[11rem] sm:max-w-[14rem]"
                  : "max-w-[12rem] sm:max-w-[14rem]"
              )}
            />
          }
        >
          {triggerBody}
        </TooltipTrigger>
        <TooltipContent>{disabledReason}</TooltipContent>
      </Tooltip>
    );
  }

  const close = () => {
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        aria-label={breadcrumbTriggerAriaLabel(label, value)}
        breadcrumbWidth={triggerWidth}
        className="flex min-w-0 items-center"
        presentation="breadcrumb"
      >
        {triggerBody}
      </PopoverTrigger>
      <PopoverContent align="start" presentation="detail" width={contentWidth}>
        <Command
          filter={(optionValue, search) =>
            optionValue.value.toLowerCase().includes(search.toLowerCase())
              ? 1
              : 0
          }
        >
          <CommandInput placeholder={`Search ${label.toLowerCase()}…`} />
          <CommandList presentation="search">
            <BreadcrumbDropdownList
              close={close}
              emptyContent={emptyContent}
              emptyResourceName={emptyResourceName}
              label={label}
              loading={loading}
              loadingMessage={loadingMessage}
              showRefreshingState={showRefreshingState}
            >
              {children}
            </BreadcrumbDropdownList>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
