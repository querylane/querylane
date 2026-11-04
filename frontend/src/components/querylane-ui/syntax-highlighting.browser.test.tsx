import { page } from "@rstest/browser";
import { cleanup } from "@rstest/browser-react";
import { afterEach, expect, rs, test } from "@rstest/core";
import { render } from "@/__tests__/render-ui";
import { BashSyntaxHighlight } from "./bash-syntax-highlight";
import { SqlCodeBlock, SqlSyntaxHighlight } from "./sql-code-block";

const SQL_SOURCE = "\tSELECT 'active' AS status;  \r\n\n";
const BASH_SOURCE = '\techo "$POSTGRES_HOST"  \r\n\n';

afterEach(async () => {
  await cleanup();
});

test.each([
  {
    expectedColors: {
      dark: {
        "'active'": "rgb(158, 203, 255)",
        SELECT: "rgb(249, 117, 131)",
      },
      light: {
        "'active'": "rgb(3, 37, 99)",
        SELECT: "rgb(160, 17, 31)",
      },
    } as Record<"dark" | "light", Record<string, string>>,
    language: "sql",
    source: SQL_SOURCE,
    content: <SqlSyntaxHighlight sql={SQL_SOURCE} />,
  },
  {
    expectedColors: {
      dark: {
        '"': "rgb(158, 203, 255)",
        echo: "rgb(121, 184, 255)",
      },
      light: {
        '"': "rgb(3, 47, 98)",
        echo: "rgb(0, 92, 197)",
      },
    } as Record<"dark" | "light", Record<string, string>>,
    language: "bash",
    source: BASH_SOURCE,
    content: <BashSyntaxHighlight code={BASH_SOURCE} />,
  },
])(
  "$language tokens switch between independent light and dark Shiki palettes after lazy loading",
  async ({ content, expectedColors, source }) => {
    const originalClassName = document.documentElement.className;
    await render(content);

    await expect
      .poll(() => document.querySelectorAll("[data-shiki-token]").length)
      .toBeGreaterThan(0);

    expect(document.querySelector("code")?.textContent).toBe(source);

    const tokens = [
      ...document.querySelectorAll<HTMLElement>("[data-shiki-token]"),
    ];
    try {
      for (const theme of ["light", "dark", "light"] as const) {
        document.documentElement.classList.toggle("dark", theme === "dark");
        document.documentElement.classList.toggle("light", theme === "light");

        const expectedEntries = Object.entries(expectedColors[theme]);
        for (const [tokenText, expectedRgb] of expectedEntries) {
          const matchedToken = tokens.find(
            (token) => token.textContent === tokenText
          );
          expect(matchedToken).toBeDefined();
          expect(matchedToken ? getComputedStyle(matchedToken).color : "").toBe(
            expectedRgb
          );
        }
      }
    } finally {
      document.documentElement.className = originalClassName;
    }
  }
);

test("oversized SQL and Bash remain exact plaintext and SQL copies verbatim in Chromium", async () => {
  const writeText = rs
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue();
  const source = `\t${"🙂".repeat(32_768)}\r\n`;
  try {
    await render(
      <>
        <SqlCodeBlock sql={source} />
        <pre>
          <BashSyntaxHighlight code={source} />
        </pre>
      </>
    );
    expect(
      [...document.querySelectorAll("code")].map((code) => code.textContent)
    ).toEqual([source, source]);
    expect(document.querySelectorAll("[data-shiki-token]")).toHaveLength(0);
    await page.getByRole("button", { name: "Copy SQL" }).click();
    expect(writeText).toHaveBeenLastCalledWith(source);
  } finally {
    writeText.mockRestore();
  }
});

test("renders HTML-like SQL payload strictly as text tokens in Chromium", async () => {
  const payload = "SELECT '<script>window.__xss=1</script><img src=x>';";
  const { container } = await render(<SqlSyntaxHighlight sql={payload} />);

  await expect
    .poll(() => container.querySelectorAll("[data-shiki-token]").length)
    .toBeGreaterThan(0);

  const code = container.querySelector("code");
  expect(code?.textContent).toBe(payload);
  expect(code?.querySelector("script")).toBeNull();
  expect(code?.querySelector("img")).toBeNull();
});
