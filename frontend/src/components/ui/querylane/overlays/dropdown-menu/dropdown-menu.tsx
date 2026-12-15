import type { ComponentProps } from "react";
import {
  DropdownMenu as BaseDropdownMenu,
  DropdownMenuContent as BaseDropdownMenuContent,
  DropdownMenuTrigger as BaseDropdownMenuTrigger,
} from "@/components/ui/overlays/dropdown-menu/dropdown-menu";

const DropdownMenu = (props: ComponentProps<typeof BaseDropdownMenu>) => (
  <BaseDropdownMenu {...props} />
);

const DropdownMenuContent = (
  props: ComponentProps<typeof BaseDropdownMenuContent>
) => <BaseDropdownMenuContent {...props} />;

const DropdownMenuTrigger = (
  props: ComponentProps<typeof BaseDropdownMenuTrigger>
) => <BaseDropdownMenuTrigger {...props} />;

export { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger };
