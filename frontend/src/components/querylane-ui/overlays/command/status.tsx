import type { ComponentProps } from "react";
import { CommandStatus as BaseCommandStatus } from "@/components/ui/overlays/command/status";

function CommandStatus(props: ComponentProps<typeof BaseCommandStatus>) {
  return <BaseCommandStatus {...props} />;
}

export { CommandStatus };
