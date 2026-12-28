import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Avatar as BaseAvatar,
  AvatarFallback as BaseAvatarFallback,
} from "@/components/ui/content/avatar";
import { roleTone } from "../tables/role-tone";

const Avatar = (props: ComponentProps<typeof BaseAvatar>) => (
  <BaseAvatar {...props} />
);

const AvatarFallback = ({
  className,
  roleKind,
  ...props
}: ComponentProps<typeof BaseAvatarFallback> &
  VariantProps<typeof roleTone>) => (
  <BaseAvatarFallback
    className={cn(roleTone({ roleKind }), className)}
    {...props}
  />
);

export { Avatar, AvatarFallback };
