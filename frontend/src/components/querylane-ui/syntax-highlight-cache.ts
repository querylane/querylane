import type { ThemedTokenWithVariants } from "shiki";

import {
  MAX_HIGHLIGHT_LINES,
  MAX_HIGHLIGHT_TOKENS,
} from "./syntax-highlight-policy";

type Language = "bash" | "sql";
interface DisplayToken {
  content: string;
  dark: string | undefined;
  key: number;
  light: string | undefined;
}
interface DisplayLine {
  key: number;
  tokens: DisplayToken[];
}
interface CacheEntry {
  cost: number;
  lines: DisplayLine[] | null;
}
interface HighlightRequest {
  language: Language;
  newlines: RegExpMatchArray | null;
  source: string;
  tokenize: () => ThemedTokenWithVariants[][];
}

// Shared SQL + Bash retention accounting, not a measured JS heap limit. Count
// UTF-16 key/content/color payload plus conservative object/array allowances.
// Only compact display tokens are retained; grammar state/explanations are not.
const MAX_RETAINED_BYTES = 2_097_152;
const BYTES_PER_CODE_UNIT = 2;
const ENTRY_BYTES = 128;
const LINE_BYTES = 64;
const TOKEN_BYTES = 64;
const cache = new Map<string, CacheEntry>();
let retainedBytes = 0;

function storeCacheEntry(key: string, entry: CacheEntry) {
  if (entry.cost > MAX_RETAINED_BYTES) {
    return;
  }
  while (retainedBytes + entry.cost > MAX_RETAINED_BYTES) {
    const oldest = cache.entries().next().value;
    if (!oldest) {
      break;
    }
    cache.delete(oldest[0]);
    retainedBytes -= oldest[1].cost;
  }
  cache.set(key, entry);
  retainedBytes += entry.cost;
}

function exceedsHighlightBudget(rawLines: ThemedTokenWithVariants[][]) {
  if (rawLines.length > MAX_HIGHLIGHT_LINES) {
    return true;
  }
  let tokenCount = 0;
  for (const line of rawLines) {
    tokenCount += line.length;
    if (tokenCount > MAX_HIGHLIGHT_TOKENS) {
      return true;
    }
  }
  return false;
}

function buildDisplayEntry(
  rawLines: ThemedTokenWithVariants[][],
  request: Pick<HighlightRequest, "newlines" | "source">,
  baseCost: number
): CacheEntry | null {
  const { newlines, source } = request;
  const expectedLineCount = (newlines?.length ?? 0) + 1;
  if (rawLines.length !== expectedLineCount) {
    return null;
  }

  let cost = baseCost;
  let nextKey = 0;
  let reconstructed = "";
  const lines = rawLines.map((line, lineIndex) => {
    const lineKey = nextKey;
    nextKey += 1;
    cost += LINE_BYTES;
    const tokens = line.map((token) => {
      const light = token.variants["light"]?.color;
      const dark = token.variants["dark"]?.color;
      reconstructed += token.content;
      cost +=
        TOKEN_BYTES +
        (token.content.length + (light?.length ?? 0) + (dark?.length ?? 0)) *
          BYTES_PER_CODE_UNIT;
      nextKey += 1;
      return { key: nextKey, content: token.content, light, dark };
    });
    const newline = newlines?.[lineIndex];
    if (newline !== undefined) {
      reconstructed += newline;
    }
    return { key: lineKey, tokens };
  });

  return reconstructed === source ? { cost, lines } : null;
}

function readHighlightTokens(request: HighlightRequest): {
  failed: boolean;
  lines: DisplayLine[] | null;
} {
  const key = `${request.language}:${request.source}`;
  const cached = cache.get(key);
  if (cached) {
    // LRU: a currently used snippet should outlive unused older snippets.
    cache.delete(key);
    cache.set(key, cached);
    return { failed: false, lines: cached.lines };
  }

  const baseCost = ENTRY_BYTES + key.length * BYTES_PER_CODE_UNIT;
  const rawLines = request.tokenize();
  if (exceedsHighlightBudget(rawLines)) {
    storeCacheEntry(key, { cost: baseCost, lines: null });
    return { failed: false, lines: null };
  }

  const entry = buildDisplayEntry(rawLines, request, baseCost);
  if (!entry) {
    return { failed: true, lines: null };
  }

  storeCacheEntry(key, entry);
  return { failed: false, lines: entry.lines };
}

function getHighlightTokens(request: HighlightRequest) {
  try {
    return readHighlightTokens(request);
  } catch {
    // Errors can contain source/credentials: report the degradation locally,
    // never forward tokenizer details to global error handling or telemetry.
    return { lines: null, failed: true };
  }
}

export { getHighlightTokens };
