import {
  Copy,
  ShieldCheck,
  ShieldExclamationPoint,
  User,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";
import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/querylane/content/avatar";
import type { RoleKind } from "@/lib/roles/kinds";

const KIND_ICON: Record<RoleKind, ComponentType<{ className?: string }>> = {
  builtin: ShieldCheck,
  group: Users,
  login: User,
  repl: Copy,
  super: ShieldExclamationPoint,
};

const ICON_SIZE: Record<"sm" | "default" | "lg", string> = {
  default: "size-4",
  lg: "size-5",
  sm: "size-3",
};

export const RoleAvatar = ({
  kind,
  size = "default",
}: {
  kind: RoleKind;
  size?: "sm" | "default" | "lg";
}) => {
  const Icon = KIND_ICON[kind];

  return (
    <Avatar size={size}>
      <AvatarFallback roleKind={kind}>
        <Icon className={ICON_SIZE[size]} />
      </AvatarFallback>
    </Avatar>
  );
};
