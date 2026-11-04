import { beforeAll, beforeEach, expect, rs, test } from "@rstest/core";
import { cleanup, render } from "@testing-library/react";
import type { ThemedTokenWithVariants } from "shiki";
import { BashSyntaxHighlight } from "./bash-syntax-highlight-content";
import { SqlSyntaxHighlight } from "./sql-syntax-highlight-content";

const FALLBACK_SELECTOR = '[data-highlight-fallback="unavailable"]';

const { tokenize } = rs.hoisted(() => ({
  tokenize: rs.fn<(source: string) => ThemedTokenWithVariants[][]>(),
}));

rs.mock("shiki/core", () => ({
  codeToTokensWithThemes: (_primitive: unknown, source: string) =>
    tokenize(source),
  createShikiPrimitive: () => ({}),
}));

const LINE_ENDING = /\r?\n/u;

function defaultTokenize(source: string): ThemedTokenWithVariants[][] {
  return source.split(LINE_ENDING).map((content) => [
    {
      content,
      offset: 0,
      variants: { light: { color: "red" }, dark: { color: "blue" } },
    },
  ]);
}

beforeAll(() => {
  // Run each language's one-time startup scanner probe once before individual
  // tests assert exact per-snippet tokenize counts.
  tokenize.mockImplementation(defaultTokenize);
  render(<SqlSyntaxHighlight sql="-- warmup" />);
  cleanup();
  render(<BashSyntaxHighlight code="# warmup" />);
  cleanup();
});

beforeEach(() => {
  tokenize.mockClear();
  tokenize.mockImplementation(defaultTokenize);
});

const languages = [
  {
    language: "SQL",
    renderCode: (source: string) => <SqlSyntaxHighlight sql={source} />,
    tokenPrefix: "--querylane-sql-token-",
    otherPrefix: "--querylane-bash-token-",
  },
  {
    language: "Bash",
    renderCode: (source: string) => <BashSyntaxHighlight code={source} />,
    tokenPrefix: "--querylane-bash-token-",
    otherPrefix: "--querylane-sql-token-",
  },
];

test.each(languages)(
  "$language bypasses tokenization above 65,536 JS code units",
  ({ renderCode }) => {
    const source = ` \t${"🙂".repeat(32_768)}\n`;
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelectorAll("[data-shiki-token]")).toHaveLength(0);
    expect(tokenize).not.toHaveBeenCalled();
    cleanup();
  }
);

function renderByLanguage(index: number, source: string) {
  render(
    index % 2 === 0 ? (
      <SqlSyntaxHighlight sql={source} />
    ) : (
      <BashSyntaxHighlight code={source} />
    )
  );
  cleanup();
}

test("SQL and Bash share a bounded LRU payload budget, promoting hot hits and evicting cold entries", () => {
  // Each 60,000-char source costs ~240 KiB in the cache (key + content UTF-16).
  // With a 2 MiB budget, 8 entries fit (~1.92 MiB); inserting more evicts LRU.
  const sources = Array.from(
    { length: 10 },
    (_, index) => `-- cache-${index} ${"x".repeat(60_000)}`
  );
  for (const [index, source] of sources.slice(0, 8).entries()) {
    renderByLanguage(index, source);
  }
  // Touch entry 0 to promote it to MRU before inserting 8 and 9.
  tokenize.mockClear();
  renderByLanguage(0, sources[0] ?? "");
  expect(tokenize).not.toHaveBeenCalled();

  // Inserting entries 8 and 9 must evict cold entries 1 and 2, NOT hot entry 0.
  renderByLanguage(8, sources[8] ?? "");
  renderByLanguage(9, sources[9] ?? "");

  tokenize.mockClear();
  renderByLanguage(0, sources[0] ?? "");
  renderByLanguage(9, sources[9] ?? "");
  expect(tokenize).not.toHaveBeenCalled();

  // Entry 1 was the oldest untouched entry and must have been evicted.
  renderByLanguage(1, sources[1] ?? "");
  expect(tokenize).toHaveBeenCalledTimes(1);

  const smallSources = Array.from(
    { length: 10 },
    (_, index) => `small-cache-${index}`
  );
  for (const source of smallSources) {
    renderByLanguage(0, source);
  }
  tokenize.mockClear();
  renderByLanguage(0, smallSources[0] ?? "");
  expect(tokenize).not.toHaveBeenCalled();
});

test.each(languages)(
  "$language bounds token DOM work for small fragmented input and caches the bailout",
  ({ renderCode }) => {
    tokenize.mockImplementationOnce(() => [
      Array.from({ length: 8193 }, () => ({
        content: "x",
        offset: 0,
        variants: { light: { color: "red" }, dark: { color: "blue" } },
      })),
    ]);
    const source = "x".repeat(8193);
    const { container, rerender } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelectorAll("[data-shiki-token]")).toHaveLength(0);
    expect(container.querySelector(FALLBACK_SELECTOR)).toBeNull();
    expect(tokenize).toHaveBeenCalledTimes(1);

    // Re-rendering the same fragmented snippet must hit the cached bailout.
    rerender(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(tokenize).toHaveBeenCalledTimes(1);
    cleanup();
  }
);

test("caches an 8,000-token highlighted entry within the 2 MiB budget and skips caching oversized entries without evicting warm entries", () => {
  const eightThousandTokens = Array.from({ length: 8000 }, () => ({
    content: "a",
    offset: 0,
    variants: { light: { color: "#111111" }, dark: { color: "#eeeeee" } },
  }));
  const denseSource = "a".repeat(8000);
  tokenize.mockImplementationOnce(() => [eightThousandTokens]);

  const first = render(<SqlSyntaxHighlight sql={denseSource} />);
  expect(first.container.querySelectorAll("[data-shiki-token]")).toHaveLength(
    8000
  );
  expect(tokenize).toHaveBeenCalledTimes(1);
  cleanup();

  // Second render of the same 8,000-token entry must hit the cache.
  const second = render(<SqlSyntaxHighlight sql={denseSource} />);
  expect(second.container.querySelectorAll("[data-shiki-token]")).toHaveLength(
    8000
  );
  expect(tokenize).toHaveBeenCalledTimes(1);
  cleanup();

  // An entry whose estimated byte cost exceeds MAX_RETAINED_BYTES (> 2 MiB via
  // long color strings across 8,000 tokens) must bypass cache insertion without
  // evicting the warm 8,000-token entry.
  const warmSource = "SELECT 'keep warm';";
  render(<SqlSyntaxHighlight sql={warmSource} />);
  cleanup();
  tokenize.mockClear();

  const hugeColor = "r".repeat(200);
  const oversizedTokens = Array.from({ length: 8000 }, () => ({
    content: "b",
    offset: 0,
    variants: { light: { color: hugeColor }, dark: { color: hugeColor } },
  }));
  const oversizedSource = "b".repeat(8000);
  tokenize.mockImplementationOnce(() => [oversizedTokens]);
  render(<SqlSyntaxHighlight sql={oversizedSource} />);
  cleanup();
  expect(tokenize).toHaveBeenCalledTimes(1);

  tokenize.mockClear();
  render(<SqlSyntaxHighlight sql={warmSource} />);
  cleanup();
  expect(tokenize).not.toHaveBeenCalled();
});

test.each(languages)(
  "$language skips blank-line-heavy tokenization",
  ({ renderCode }) => {
    const source = "\n".repeat(4096);
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelectorAll("[data-shiki-token]")).toHaveLength(0);
    expect(tokenize).not.toHaveBeenCalled();
    cleanup();
  }
);

test.each(languages)(
  "$language tokenizer errors stay local without poisoning subsequent healthy snippets",
  ({ renderCode }) => {
    tokenize.mockImplementationOnce(() => {
      throw new Error("Tokenizer unavailable");
    });
    const brokenSource = "\t tokenizer failure  \nSELECT '🙂';\n";
    const { container } = render(renderCode(brokenSource));
    expect(container.querySelector("code")?.textContent).toBe(brokenSource);
    expect(container.querySelector(FALLBACK_SELECTOR)?.textContent).toBe(
      "Syntax highlighting unavailable. Showing plain text."
    );
    expect(container.querySelector("[role=status]")).toBeNull();
    cleanup();

    const healthySource = "SELECT 42 AS answer;";
    const healthy = render(renderCode(healthySource));
    expect(healthy.container.querySelector("code")?.textContent).toBe(
      healthySource
    );
    expect(
      healthy.container.querySelectorAll("[data-shiki-token]").length
    ).toBeGreaterThan(0);
    expect(healthy.container.querySelector(FALLBACK_SELECTOR)).toBeNull();
    cleanup();
  }
);

test("inline SQL suppresses the multi-line fallback notice on tokenizer failure", () => {
  tokenize.mockImplementationOnce(() => {
    throw new Error("Tokenizer unavailable");
  });
  const source = "SELECT 1 FROM orders;";
  const { container } = render(
    <SqlSyntaxHighlight showNotice={false} sql={source} />
  );
  expect(container.querySelector("code")?.textContent).toBe(source);
  expect(container.querySelector(FALLBACK_SELECTOR)).toBeNull();
  expect(container.querySelector("[role=status]")).toBeNull();
  cleanup();
});

test.each(languages)(
  "$language fails closed to exact plaintext if tokenizer output alters or truncates source",
  ({ renderCode }) => {
    tokenize.mockImplementationOnce(() => [
      [
        {
          content: "SELECT 1",
          offset: 0,
          variants: { light: { color: "red" }, dark: { color: "blue" } },
        },
      ],
    ]);
    const source = "SELECT 1 WHERE tenant_id = 42;";
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelectorAll("[data-shiki-token]")).toHaveLength(0);
    expect(container.querySelector(FALLBACK_SELECTOR)?.textContent).toBe(
      "Syntax highlighting unavailable. Showing plain text."
    );
    cleanup();
  }
);

test.each(languages)(
  "$language keeps original mixed line endings, tabs, blank lines and Unicode with language-scoped CSS variables",
  ({ renderCode, tokenPrefix, otherPrefix }) => {
    const source = "\tSELECT '🙂';  \r\n\r\n  -- tail\n\t";
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    const tokens = [...container.querySelectorAll("[data-shiki-token]")];
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) {
      const style = token.getAttribute("style") ?? "";
      expect(style).toContain(`${tokenPrefix}light`);
      expect(style).toContain(`${tokenPrefix}dark`);
      expect(style).not.toContain(otherPrefix);
    }
    cleanup();
  }
);

test.each(languages)(
  "$language renders HTML-like payloads strictly as text with zero injected elements",
  ({ renderCode }) => {
    const source = "SELECT '<script>alert(1)</script><img src=x onerror=1>';";
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    cleanup();
  }
);

test.each(languages)(
  "$language still highlights at the 65,536 code-unit limit",
  ({ renderCode }) => {
    const source = "🙂".repeat(32_768);
    const { container } = render(renderCode(source));
    expect(container.querySelector("code")?.textContent).toBe(source);
    expect(container.querySelectorAll("[data-shiki-token]")).toHaveLength(1);
    expect(tokenize).toHaveBeenCalledTimes(1);
    cleanup();
  }
);
