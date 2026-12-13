import type { ComponentProps } from "react";
import {
  Command as BaseCommand,
  CommandInput as BaseCommandInput,
} from "@/components/ui/overlays/command/command";

function Command(props: ComponentProps<typeof BaseCommand>) {
  return <BaseCommand {...props} />;
}

function CommandInput(props: ComponentProps<typeof BaseCommandInput>) {
  return <BaseCommandInput {...props} />;
}

export { Command, CommandInput };
