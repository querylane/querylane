"use client";

import { isNonEmptyString } from "@/lib/value-guards";

export const FieldError = ({ error }: { error: string | undefined }) =>
  isNonEmptyString(error) ? (
    <p className="text-xs text-destructive" role="alert">
      {error}
    </p>
  ) : null;
