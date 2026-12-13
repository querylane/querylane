import type { ComponentProps } from "react";
import {
  DropdownMenuSub as BaseDropdownMenuSub,
  DropdownMenuSubContent as BaseDropdownMenuSubContent,
  DropdownMenuSubTrigger as BaseDropdownMenuSubTrigger,
} from "@/components/ui/overlays/dropdown-menu/submenu";

function DropdownMenuSub(props: ComponentProps<typeof BaseDropdownMenuSub>) {
  return <BaseDropdownMenuSub {...props} />;
}

function DropdownMenuSubContent(
  props: ComponentProps<typeof BaseDropdownMenuSubContent>
) {
  return <BaseDropdownMenuSubContent {...props} />;
}

function DropdownMenuSubTrigger(
  props: ComponentProps<typeof BaseDropdownMenuSubTrigger>
) {
  return <BaseDropdownMenuSubTrigger {...props} />;
}

export { DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger };
