"use client";

import { lazy } from "react";
import { OptionalHighlight, PlaintextCode } from "./plaintext-code";

function UnavailableBash({ code }: { code: string }) {
  return <PlaintextCode failed={true} language="bash" source={code} />;
}

const HighlightedBash = lazy(async () => {
  try {
    const module = await import("./bash-syntax-highlight-content");
    return { default: module.BashSyntaxHighlight };
  } catch {
    return { default: UnavailableBash };
  }
});

export function BashSyntaxHighlight({ code }: { code: string }) {
  return (
    <OptionalHighlight language="bash" source={code}>
      <HighlightedBash code={code} />
    </OptionalHighlight>
  );
}
