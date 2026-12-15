import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { Skeleton as BaseSkeleton } from "@/components/ui/feedback/skeleton";

const skeletonPresentations = cva("", {
  variants: {
    presentation: {
      control: "rounded-md",
      glyph: "rounded-sm",
      round: "rounded-full",
    },
  },
});

const Skeleton = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseSkeleton> &
  VariantProps<typeof skeletonPresentations>) => (
  <BaseSkeleton
    className={cn(skeletonPresentations({ presentation }), className)}
    {...props}
  />
);

export { Skeleton };
