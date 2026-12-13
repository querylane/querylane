import type { ComponentProps } from "react";
import {
  DropdownMenu as BaseDropdownMenu,
  DropdownMenuContent as BaseDropdownMenuContent,
  DropdownMenuTrigger as BaseDropdownMenuTrigger,
} from "@/components/ui/overlays/dropdown-menu/dropdown-menu";

function DropdownMenu(props: ComponentProps<typeof BaseDropdownMenu>) {
  return <BaseDropdownMenu {...props} />;
}

function DropdownMenuContent(
  props: ComponentProps<typeof BaseDropdownMenuContent>
) {
  return <BaseDropdownMenuContent {...props} />;
}

function DropdownMenuTrigger(
  props: ComponentProps<typeof BaseDropdownMenuTrigger>
) {
  return <BaseDropdownMenuTrigger {...props} />;
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger };
