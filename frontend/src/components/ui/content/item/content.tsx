import { cn } from "cn";
import type * as React from "react";

const ItemContent = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex flex-1 flex-col gap-1 group-data-[size=xs]/item:gap-0 [&+[data-querylane-slot=item-content]]:flex-none",
      className
    )}
    data-querylane-slot="item-content"
    {...props}
  />
);

const ItemTitle = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "line-clamp-1 flex w-fit items-center gap-2 text-sm leading-snug font-medium underline-offset-4",
      className
    )}
    data-querylane-slot="item-title"
    {...props}
  />
);

const ItemDescription = ({
  className,
  ...props
}: React.ComponentProps<"p">) => (
  <p
    className={cn(
      "line-clamp-2 text-left text-sm leading-normal font-normal text-muted-foreground group-data-[size=xs]/item:text-xs [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
      className
    )}
    data-querylane-slot="item-description"
    {...props}
  />
);

const ItemActions = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn("flex items-center gap-2", className)}
    data-querylane-slot="item-actions"
    {...props}
  />
);

const ItemHeader = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex basis-full items-center justify-between gap-2",
      className
    )}
    data-querylane-slot="item-header"
    {...props}
  />
);

const ItemFooter = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex basis-full items-center justify-between gap-2",
      className
    )}
    data-querylane-slot="item-footer"
    {...props}
  />
);

export {
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemTitle,
};
