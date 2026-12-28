import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { Spinner as BaseSpinner } from "@/components/ui/feedback/spinner";

const spinnerPresentations = cva("", {
  variants: {
    presentation: {
      muted: "text-muted-foreground",
    },
  },
});

const Spinner = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSpinner> &
  VariantProps<typeof spinnerPresentations>) => (
  <BaseSpinner
    className={cn(spinnerPresentations({ presentation }), className)}
    {...props}
  />
);

export { Spinner };
