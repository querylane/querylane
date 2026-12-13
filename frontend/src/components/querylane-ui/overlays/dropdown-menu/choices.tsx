import type { ComponentProps } from "react";
import {
  DropdownMenuCheckboxItem as BaseDropdownMenuCheckboxItem,
  DropdownMenuRadioGroup as BaseDropdownMenuRadioGroup,
  DropdownMenuRadioItem as BaseDropdownMenuRadioItem,
} from "@/components/ui/overlays/dropdown-menu/choices";

function DropdownMenuCheckboxItem(
  props: ComponentProps<typeof BaseDropdownMenuCheckboxItem>
) {
  return <BaseDropdownMenuCheckboxItem {...props} />;
}

function DropdownMenuRadioGroup(
  props: ComponentProps<typeof BaseDropdownMenuRadioGroup>
) {
  return <BaseDropdownMenuRadioGroup {...props} />;
}

function DropdownMenuRadioItem(
  props: ComponentProps<typeof BaseDropdownMenuRadioItem>
) {
  return <BaseDropdownMenuRadioItem {...props} />;
}

export {
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
};
