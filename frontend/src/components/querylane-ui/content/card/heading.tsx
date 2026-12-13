import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  CardAction as BaseCardAction,
  CardDescription as BaseCardDescription,
  CardHeader as BaseCardHeader,
  CardTitle as BaseCardTitle,
} from "@/components/ui/content/card/heading";
import { cn } from "@/lib/utils";

const cardHeaderPresentations = cva("", {
  variants: {
    presentation: {
      compact: "py-4",
      spacious: "gap-3",
      definition: "border-b bg-muted/40 py-3",
      insights: "border-b py-4",
      "insights-stacked": "gap-3 py-4",
      section: "gap-4",
      inset: "px-4",
      "compact-row": "gap-2",
      "definition-plain": "py-3",
      "definition-separated": "border-b py-3",
    },
  },
});

function CardHeader({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCardHeader> &
  VariantProps<typeof cardHeaderPresentations>) {
  return (
    <BaseCardHeader
      className={cn(cardHeaderPresentations({ presentation }), className)}
      {...props}
    />
  );
}

const cardTitlePresentations = cva("", {
  variants: {
    presentation: {
      icon: "gap-2",
      section: "gap-2 text-base",
    },
  },
});

function CardTitle({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCardTitle> &
  VariantProps<typeof cardTitlePresentations>) {
  return (
    <BaseCardTitle
      className={cn(cardTitlePresentations({ presentation }), className)}
      {...props}
    />
  );
}

const cardDescriptionPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono text-xs",
    },
  },
});

function CardDescription({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCardDescription> &
  VariantProps<typeof cardDescriptionPresentations>) {
  return (
    <BaseCardDescription
      className={cn(cardDescriptionPresentations({ presentation }), className)}
      {...props}
    />
  );
}

function CardAction(props: ComponentProps<typeof BaseCardAction>) {
  return <BaseCardAction {...props} />;
}

export { CardAction, CardDescription, CardHeader, CardTitle };
