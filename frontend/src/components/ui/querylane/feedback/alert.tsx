import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Alert as BaseAlert,
  AlertAction as BaseAlertAction,
  AlertDescription as BaseAlertDescription,
  AlertTitle as BaseAlertTitle,
} from "@/components/ui/feedback/alert";

const alertDescriptionPresentations = cva("", {
  variants: {
    presentation: {
      stacked: "space-y-3",
      "onboarding-warning": "text-warning-100/70",
      "onboarding-notice": "text-warning-100/75",
      compact: "text-xs leading-relaxed",
    },
  },
});

const AlertDescription = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAlertDescription> &
  VariantProps<typeof alertDescriptionPresentations>) => (
  <BaseAlertDescription
    className={cn(alertDescriptionPresentations({ presentation }), className)}
    {...props}
  />
);

const alertPresentations = cva("", {
  variants: {
    presentation: {
      "onboarding-warning": "border-warning-400/20 bg-warning-500/6",
      "onboarding-notice": "border-warning-400/25 bg-warning-500/8",
      "responsive-action":
        "has-data-[querylane-slot=alert-action]:pr-4 sm:has-data-[querylane-slot=alert-action]:pr-44",
      compact: "px-3 py-2",
      insights: "has-data-[querylane-slot=alert-action]:pr-4",
      "insights-error":
        "border-destructive/30 bg-destructive/5 has-data-[querylane-slot=alert-action]:pr-4",
    },
  },
});

const Alert = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAlert> &
  VariantProps<typeof alertPresentations>) => (
  <BaseAlert
    className={cn(alertPresentations({ presentation }), className)}
    {...props}
  />
);

const alertTitlePresentations = cva("", {
  variants: {
    presentation: {
      "onboarding-warning": "text-warning-100",
    },
  },
});

const AlertTitle = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAlertTitle> &
  VariantProps<typeof alertTitlePresentations>) => (
  <BaseAlertTitle
    className={cn(alertTitlePresentations({ presentation }), className)}
    {...props}
  />
);

const AlertAction = (props: ComponentProps<typeof BaseAlertAction>) => (
  <BaseAlertAction {...props} />
);

export { Alert, AlertAction, AlertDescription, AlertTitle };
