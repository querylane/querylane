import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  InputGroup as BaseInputGroup,
  InputGroupAddon as BaseInputGroupAddon,
  InputGroupButton as BaseInputGroupButton,
  InputGroupInput as BaseInputGroupInput,
  InputGroupText as BaseInputGroupText,
  InputGroupTextarea as BaseInputGroupTextarea,
} from "@/components/ui/forms/input-group";

const inputGroupInputPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "px-1 font-mono text-xs",
    },
  },
});

const InputGroupInput = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseInputGroupInput> &
  VariantProps<typeof inputGroupInputPresentations>) => (
  <BaseInputGroupInput
    className={cn(inputGroupInputPresentations({ presentation }), className)}
    {...props}
  />
);

const inputGroupAddonPresentations = cva("", {
  variants: {
    presentation: {
      compact: "gap-1",
    },
  },
});

const InputGroupAddon = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseInputGroupAddon> &
  VariantProps<typeof inputGroupAddonPresentations>) => (
  <BaseInputGroupAddon
    className={cn(inputGroupAddonPresentations({ presentation }), className)}
    {...props}
  />
);

const inputGroupTextPresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono text-xs",
    },
  },
});

const InputGroupText = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseInputGroupText> &
  VariantProps<typeof inputGroupTextPresentations>) => (
  <BaseInputGroupText
    className={cn(inputGroupTextPresentations({ presentation }), className)}
    {...props}
  />
);

const InputGroup = (props: ComponentProps<typeof BaseInputGroup>) => (
  <BaseInputGroup {...props} />
);

const InputGroupButton = (
  props: ComponentProps<typeof BaseInputGroupButton>
) => <BaseInputGroupButton {...props} />;

const InputGroupTextarea = (
  props: ComponentProps<typeof BaseInputGroupTextarea>
) => <BaseInputGroupTextarea {...props} />;

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
};
