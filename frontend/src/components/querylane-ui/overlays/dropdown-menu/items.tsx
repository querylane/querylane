import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  DropdownMenuGroup as BaseDropdownMenuGroup,
  DropdownMenuItem as BaseDropdownMenuItem,
  DropdownMenuLabel as BaseDropdownMenuLabel,
  DropdownMenuSeparator as BaseDropdownMenuSeparator,
  DropdownMenuShortcut as BaseDropdownMenuShortcut,
} from "@/components/ui/overlays/dropdown-menu/items";
import { cn } from "@/lib/utils";

const dropdownMenuLabelPresentations = cva("", {
  variants: {
    presentation: {
      stacked: "gap-0.5",
    },
  },
});

function DropdownMenuLabel({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDropdownMenuLabel> &
  VariantProps<typeof dropdownMenuLabelPresentations>) {
  return (
    <BaseDropdownMenuLabel
      className={cn(
        dropdownMenuLabelPresentations({ presentation }),
        className
      )}
      {...props}
    />
  );
}

const dropdownMenuItemPresentations = cva("", {
  variants: {
    presentation: {
      compact: "gap-2 text-xs",
    },
  },
});

function DropdownMenuItem({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDropdownMenuItem> &
  VariantProps<typeof dropdownMenuItemPresentations>) {
  return (
    <BaseDropdownMenuItem
      className={cn(dropdownMenuItemPresentations({ presentation }), className)}
      {...props}
    />
  );
}

function DropdownMenuGroup(
  props: ComponentProps<typeof BaseDropdownMenuGroup>
) {
  return <BaseDropdownMenuGroup {...props} />;
}

function DropdownMenuSeparator(
  props: ComponentProps<typeof BaseDropdownMenuSeparator>
) {
  return <BaseDropdownMenuSeparator {...props} />;
}

function DropdownMenuShortcut(
  props: ComponentProps<typeof BaseDropdownMenuShortcut>
) {
  return <BaseDropdownMenuShortcut {...props} />;
}

export {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
};
