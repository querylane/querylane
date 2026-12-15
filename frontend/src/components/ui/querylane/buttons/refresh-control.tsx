import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { RefreshControl as BaseRefreshControl } from "@/components/ui/buttons/refresh-control";

const refreshControlPresentations = cva("", {
  variants: {
    presentation: {
      compact: "text-xs text-muted-foreground",
    },
  },
});

const RefreshControl = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseRefreshControl> &
  VariantProps<typeof refreshControlPresentations>) => (
  <BaseRefreshControl
    className={cn(refreshControlPresentations({ presentation }), className)}
    {...props}
  />
);

export { RefreshControl };
