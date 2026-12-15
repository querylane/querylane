import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  ButtonGroup as BaseButtonGroup,
  ButtonGroupSeparator as BaseButtonGroupSeparator,
} from "@/components/ui/buttons/group";

const buttonGroupSeparatorPresentations = cva("", {
  variants: {
    presentation: {
      "on-primary": "bg-primary/70",
    },
  },
});

const ButtonGroupSeparator = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseButtonGroupSeparator> &
  VariantProps<typeof buttonGroupSeparatorPresentations>) => (
  <BaseButtonGroupSeparator
    className={cn(
      buttonGroupSeparatorPresentations({ presentation }),
      className
    )}
    {...props}
  />
);

const ButtonGroup = (props: ComponentProps<typeof BaseButtonGroup>) => (
  <BaseButtonGroup {...props} />
);

export { ButtonGroup, ButtonGroupSeparator };
