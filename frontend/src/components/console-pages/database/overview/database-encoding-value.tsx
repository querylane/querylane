"use client";

import { cn } from "cn";
import { Badge } from "@/components/ui/querylane/content/badge";

interface DatabaseEncodingValueProps {
  characterSet: string;
  className?: string | undefined;
  collation: string;
}

const DatabaseEncodingValue = ({
  characterSet,
  className,
  collation,
}: DatabaseEncodingValueProps) => {
  const trimmedCharacterSet = characterSet.trim();
  const trimmedCollation = collation.trim();

  if (!(trimmedCharacterSet || trimmedCollation)) {
    return "—";
  }

  const encodingTitle =
    trimmedCharacterSet && trimmedCollation
      ? `${trimmedCharacterSet} / ${trimmedCollation}`
      : trimmedCharacterSet || trimmedCollation;

  return (
    <span
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-2",
        className
      )}
      title={encodingTitle}
    >
      {trimmedCharacterSet ? (
        <Badge className="h-6" presentation="encoding" variant="outline">
          {trimmedCharacterSet}
        </Badge>
      ) : null}
      {trimmedCollation ? (
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
          {trimmedCollation}
        </span>
      ) : null}
    </span>
  );
};

export { DatabaseEncodingValue };
