import type { PartProps } from "@ui-sdk/react/primitive";
import { renderElement } from "@ui-sdk/react/primitive";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";
import { Separator } from "@/components/ui/layout/separator";

const ItemGroup = ({ className, ...props }: React.ComponentProps<"ul">) => (
  <ul
    className={cn(
      "group/item-group flex w-full flex-col gap-4 has-data-[size=sm]:gap-2.5 has-data-[size=xs]:gap-2",
      className
    )}
    data-querylane-slot="item-group"
    {...props}
  />
);

const ItemSeparator = ({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) => (
  <Separator
    className={cn("my-2", className)}
    data-querylane-slot="item-separator"
    orientation="horizontal"
    {...props}
  />
);

const itemVariants = cva(
  "group/item flex w-full flex-wrap items-center rounded-md border text-sm transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [a]:transition-colors [a]:hover:bg-muted",
  {
    variants: {
      variant: {
        default: "border-transparent",
        outline: "border-border",
        muted: "border-transparent bg-muted/50",
      },
      size: {
        default: "gap-3.5 px-4 py-3.5",
        sm: "gap-2.5 px-3 py-2.5",
        xs: "gap-2 px-2.5 py-2 in-data-[querylane-slot=dropdown-menu-content]:p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Item = ({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: PartProps<"div"> & VariantProps<typeof itemVariants>) =>
  renderElement(
    "div",
    {
      ...props,
      className: cn(itemVariants({ variant, size, className })),
      "data-querylane-slot": "item",
      "data-variant": variant,
      "data-size": size,
    },
    render,
    {
      slot: "item",
      variant,
      size,
    }
  );

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 group-has-data-[querylane-slot=item-description]/item:translate-y-0.5 group-has-data-[querylane-slot=item-description]/item:self-start [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "[&_svg:not([class*='size-'])]:size-4",
        image:
          "size-10 overflow-hidden rounded-sm group-data-[size=sm]/item:size-8 group-data-[size=xs]/item:size-6 [&_img]:size-full [&_img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const ItemMedia = ({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) => (
  <div
    className={cn(itemMediaVariants({ variant, className }))}
    data-querylane-slot="item-media"
    data-variant={variant}
    {...props}
  />
);

export { Item, ItemGroup, ItemMedia, ItemSeparator };
