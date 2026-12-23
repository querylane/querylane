import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Command as BaseCommand,
  CommandInput as BaseCommandInput,
} from "@/components/ui/overlays/command/command";

const Command = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommand> & { presentation?: "palette" }) => (
  <BaseCommand
    className={cn(presentation === "palette" && "p-0", className)}
    {...props}
  />
);

const CommandInput = (props: ComponentProps<typeof BaseCommandInput>) => (
  <BaseCommandInput {...props} />
);

export { Command, CommandInput };
