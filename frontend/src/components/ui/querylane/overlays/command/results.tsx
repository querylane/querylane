import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  CommandEmpty as BaseCommandEmpty,
  CommandGroup as BaseCommandGroup,
  CommandItem as BaseCommandItem,
  CommandList as BaseCommandList,
  CommandSeparator as BaseCommandSeparator,
  CommandShortcut as BaseCommandShortcut,
} from "@/components/ui/overlays/command/results";

const commandEmptyPresentations = cva("", {
  variants: {
    presentation: {
      compact: "py-4 text-sm text-muted-foreground",
      flush: "p-0",
    },
  },
});

const CommandEmpty = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommandEmpty> &
  VariantProps<typeof commandEmptyPresentations>) => (
  <BaseCommandEmpty
    className={cn(commandEmptyPresentations({ presentation }), className)}
    {...props}
  />
);

const commandListPresentations = cva("", {
  variants: {
    presentation: {
      search: "pt-1",
      palette: "max-h-[380px] pb-1.5",
    },
  },
});

const CommandList = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommandList> &
  VariantProps<typeof commandListPresentations>) => (
  <BaseCommandList
    className={cn(commandListPresentations({ presentation }), className)}
    {...props}
  />
);

const commandItemPresentations = cva("", {
  variants: {
    presentation: {
      secondary: "opacity-60",
      palette: "rounded-none! px-4 py-2 [&>svg:last-child]:hidden",
    },
  },
});

const CommandItem = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommandItem> &
  VariantProps<typeof commandItemPresentations>) => (
  <BaseCommandItem
    className={cn(commandItemPresentations({ presentation }), className)}
    {...props}
  />
);

const CommandGroup = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommandGroup> & { presentation?: "palette" }) => (
  <BaseCommandGroup
    className={cn(
      presentation === "palette" &&
        "p-0 **:data-[querylane-slot=command-group-label]:px-4 **:data-[querylane-slot=command-group-label]:pt-2.5 **:data-[querylane-slot=command-group-label]:pb-1 **:data-[querylane-slot=command-group-label]:font-semibold **:data-[querylane-slot=command-group-label]:tracking-section **:data-[querylane-slot=command-group-label]:text-(length:--text-micro-lg) **:data-[querylane-slot=command-group-label]:uppercase",
      className
    )}
    {...props}
  />
);

const CommandSeparator = (
  props: ComponentProps<typeof BaseCommandSeparator>
) => <BaseCommandSeparator {...props} />;

const CommandShortcut = (props: ComponentProps<typeof BaseCommandShortcut>) => (
  <BaseCommandShortcut {...props} />
);

export {
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
};
