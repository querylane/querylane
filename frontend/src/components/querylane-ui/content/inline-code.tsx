import type { ComponentProps } from "react";
import { InlineCode as BaseInlineCode } from "@/components/ui/content/inline-code";
import { cn } from "@/lib/utils";

export function InlineCode({
  className,
  ...props
}: ComponentProps<typeof BaseInlineCode>) {
  return (
    <BaseInlineCode
      className={cn("[overflow-wrap:anywhere] text-foreground", className)}
      {...props}
    />
  );
}
