import type { ComponentProps } from "react";
import {
  DropdownMenuCheckboxItem as BaseDropdownMenuCheckboxItem,
  DropdownMenuRadioGroup as BaseDropdownMenuRadioGroup,
  DropdownMenuRadioItem as BaseDropdownMenuRadioItem,
} from "@/components/ui/overlays/dropdown-menu/choices";

const DropdownMenuCheckboxItem = (
  props: ComponentProps<typeof BaseDropdownMenuCheckboxItem>
) => <BaseDropdownMenuCheckboxItem {...props} />;

const DropdownMenuRadioGroup = (
  props: ComponentProps<typeof BaseDropdownMenuRadioGroup>
) => <BaseDropdownMenuRadioGroup {...props} />;

const DropdownMenuRadioItem = (
  props: ComponentProps<typeof BaseDropdownMenuRadioItem>
) => <BaseDropdownMenuRadioItem {...props} />;

export {
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
};
