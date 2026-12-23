import type { ComponentProps } from "react";
import { CommandStatus as BaseCommandStatus } from "@/components/ui/overlays/command/status";

const CommandStatus = (props: ComponentProps<typeof BaseCommandStatus>) => (
  <BaseCommandStatus {...props} />
);

export { CommandStatus };
