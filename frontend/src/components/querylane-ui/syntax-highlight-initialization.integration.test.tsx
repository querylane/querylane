import { expect, rs, test } from "@rstest/core";
import { cleanup, render } from "@testing-library/react";
import { BashSyntaxHighlight } from "./bash-syntax-highlight-content";
import { HighlightedCode } from "./highlighted-code";
import { SqlSyntaxHighlight } from "./sql-syntax-highlight-content";

const FALLBACK_SELECTOR = '[data-highlight-fallback="unavailable"]';

const { initialize, tokenize } = rs.hoisted(() => ({
  initialize: rs.fn<() => Record<string, unknown>>(() => {
    throw new Error("Grammar initialization failed");
  }),
  tokenize: rs.fn<() => unknown>(() => {
    throw new Error("Scanner startup failed");
  }),
}));

rs.mock("shiki/core", () => ({
  codeToTokensWithThemes: tokenize,
  createShikiPrimitive: initialize,
}));

test.each([
  {
    language: "sql",
    renderCode: (source: string) => <SqlSyntaxHighlight sql={source} />,
  },
  {
    language: "bash",
    renderCode: (source: string) => <BashSyntaxHighlight code={source} />,
  },
])(
  "$language initialization failure latches once per language and stays readable across re-renders",
  ({ renderCode }) => {
    const firstSource = "  initialization failure\r\n\t🙂\n";
    const { container, rerender } = render(renderCode(firstSource));
    expect(container.querySelector("code")?.textContent).toBe(firstSource);
    expect(container.querySelector(FALLBACK_SELECTOR)?.textContent).toBe(
      "Syntax highlighting unavailable. Showing plain text."
    );
    expect(initialize).toHaveBeenCalledTimes(1);

    const secondSource = "SELECT 2 -- must not retry failed grammar init\n";
    rerender(renderCode(secondSource));
    expect(container.querySelector("code")?.textContent).toBe(secondSource);
    expect(container.querySelector(FALLBACK_SELECTOR)?.textContent).toBe(
      "Syntax highlighting unavailable. Showing plain text."
    );
    expect(initialize).toHaveBeenCalledTimes(1);
    cleanup();
  }
);

test("lazy scanner startup failure latches initializationFailed before publishing the highlighter", () => {
  initialize.mockClear();
  tokenize.mockClear();
  initialize.mockImplementationOnce(() => ({}));
  const config: Parameters<typeof HighlightedCode>[0]["config"] = {
    language: "sql",
    options: { langs: [], themes: [] },
    themes: { dark: "github-dark", light: "github-light-high-contrast" },
  };

  const { container, rerender } = render(
    <HighlightedCode
      config={config}
      source="SELECT 1;"
      tokenClassName={undefined}
    />
  );
  expect(container.querySelector("code")?.textContent).toBe("SELECT 1;");
  expect(container.querySelector(FALLBACK_SELECTOR)?.textContent).toBe(
    "Syntax highlighting unavailable. Showing plain text."
  );
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(tokenize).toHaveBeenCalledTimes(1);

  rerender(
    <HighlightedCode
      config={config}
      source="SELECT 2;"
      tokenClassName={undefined}
    />
  );
  expect(container.querySelector("code")?.textContent).toBe("SELECT 2;");
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(tokenize).toHaveBeenCalledTimes(1);
  cleanup();
});
