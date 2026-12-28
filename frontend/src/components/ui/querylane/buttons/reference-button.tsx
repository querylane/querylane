import { cn } from "cn";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";

const ReferenceButton = ({
  className,
  ...props
}: ComponentProps<typeof Button>) => (
  <Button
    className={cn(
      "text-reference underline decoration-dotted underline-offset-4 hover:text-reference-hover hover:underline",
      className
    )}
    variant="link"
    {...props}
  />
);

export { ReferenceButton };
