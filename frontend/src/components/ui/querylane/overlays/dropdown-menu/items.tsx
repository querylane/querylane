import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  DropdownMenuGroup as BaseDropdownMenuGroup,
  DropdownMenuItem as BaseDropdownMenuItem,
  DropdownMenuLabel as BaseDropdownMenuLabel,
  DropdownMenuSeparator as BaseDropdownMenuSeparator,
  DropdownMenuShortcut as BaseDropdownMenuShortcut,
} from "@/components/ui/overlays/dropdown-menu/items";

const dropdownMenuLabelPresentations = cva("", {
  variants: {
    presentation: {
      stacked: "gap-0.5",
    },
  },
});

const DropdownMenuLabel = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDropdownMenuLabel> &
  VariantProps<typeof dropdownMenuLabelPresentations>) => (
  <BaseDropdownMenuLabel
    className={cn(dropdownMenuLabelPresentations({ presentation }), className)}
    {...props}
  />
);

const dropdownMenuItemPresentations = cva("", {
  variants: {
    presentation: {
      compact: "gap-2 text-xs",
    },
  },
});

const DropdownMenuItem = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseDropdownMenuItem> &
  VariantProps<typeof dropdownMenuItemPresentations>) => (
  <BaseDropdownMenuItem
    className={cn(dropdownMenuItemPresentations({ presentation }), className)}
    {...props}
  />
);

const DropdownMenuGroup = (
  props: ComponentProps<typeof BaseDropdownMenuGroup>
) => <BaseDropdownMenuGroup {...props} />;

const DropdownMenuSeparator = (
  props: ComponentProps<typeof BaseDropdownMenuSeparator>
) => <BaseDropdownMenuSeparator {...props} />;

const DropdownMenuShortcut = (
  props: ComponentProps<typeof BaseDropdownMenuShortcut>
) => <BaseDropdownMenuShortcut {...props} />;

export {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
};
