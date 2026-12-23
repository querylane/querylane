import { cn } from "cn";
import type { ComponentProps } from "react";
import { InlineCode as BaseInlineCode } from "@/components/ui/content/inline-code";

export const InlineCode = ({
  className,
  ...props
}: ComponentProps<typeof BaseInlineCode>) => (
  <BaseInlineCode
    className={cn("[overflow-wrap:anywhere] text-foreground", className)}
    {...props}
  />
);
