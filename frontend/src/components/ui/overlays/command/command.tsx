import {
  Command as CommandPrimitive,
  CommandInput as CommandPrimitiveInput,
} from "@ui-sdk/react/command";
import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import type * as React from "react";
import { InputGroup, InputGroupAddon } from "@/components/ui/forms/input-group";

const Command = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) => (
  <CommandPrimitive
    className={cn(
      "flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground",
      className
    )}
    data-querylane-slot="command"
    {...props}
  />
);

const CommandInput = ({
  "aria-label": ariaLabel,
  className,
  placeholder,
  presentation,
  ...props
}: React.ComponentProps<typeof CommandPrimitiveInput> & {
  presentation?: "palette";
}) => (
  <div
    className={presentation === "palette" ? "p-0" : "p-1 pb-0"}
    data-querylane-slot="command-input-wrapper"
  >
    <InputGroup
      className={
        presentation === "palette"
          ? "h-[52px]! rounded-none! border-0! border-b! border-border! bg-transparent! shadow-none! *:data-[querylane-slot=input-group-addon]:pl-4!"
          : "h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[querylane-slot=input-group-addon]:pl-2!"
      }
    >
      <CommandPrimitiveInput
        aria-label={ariaLabel ?? placeholder ?? "Search commands"}
        className={cn(
          "w-full text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
          presentation === "palette" && "pr-16",
          className
        )}
        data-querylane-slot="command-input"
        placeholder={placeholder}
        {...props}
      />
      <InputGroupAddon>
        <SearchIcon className="size-4 shrink-0 opacity-50" />
      </InputGroupAddon>
    </InputGroup>
  </div>
);

export { Command, CommandInput };
