"use client";

import type { Table2 } from "lucide-react";

function ResultsPlaceholder({
  description,
  icon: Icon,
  title,
}: {
  description: string;
  icon: typeof Table2;
  title: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <Icon aria-hidden="true" className="size-6 text-muted-foreground/60" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

export { ResultsPlaceholder };
