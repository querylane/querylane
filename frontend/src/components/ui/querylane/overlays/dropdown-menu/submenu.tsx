import type { ComponentProps } from "react";
import {
  DropdownMenuSub as BaseDropdownMenuSub,
  DropdownMenuSubContent as BaseDropdownMenuSubContent,
  DropdownMenuSubTrigger as BaseDropdownMenuSubTrigger,
} from "@/components/ui/overlays/dropdown-menu/submenu";

const DropdownMenuSub = (props: ComponentProps<typeof BaseDropdownMenuSub>) => (
  <BaseDropdownMenuSub {...props} />
);

const DropdownMenuSubContent = (
  props: ComponentProps<typeof BaseDropdownMenuSubContent>
) => <BaseDropdownMenuSubContent {...props} />;

const DropdownMenuSubTrigger = (
  props: ComponentProps<typeof BaseDropdownMenuSubTrigger>
) => <BaseDropdownMenuSubTrigger {...props} />;

export { DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger };
