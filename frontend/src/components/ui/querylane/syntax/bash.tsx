"use client";

import { lazy, Suspense } from "react";

const HighlightedBash = lazy(async () => {
  const { BashSyntaxHighlight: Highlight } = await import("./bash-content");

  return { default: Highlight };
});

export const BashSyntaxHighlight = ({ code }: { code: string }) => (
  <Suspense fallback={<code data-language="bash">{code}</code>}>
    <HighlightedBash code={code} />
  </Suspense>
);
