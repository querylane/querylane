import { expect, test } from "@rstest/core";
import { renderToStaticMarkup } from "react-dom/server";
import { useTheme } from "@/theme/context";
import { ThemeProvider } from "@/theme/provider";

const ThemeProbe = () => {
  const { theme } = useTheme();

  return <output>{theme}</output>;
};

test("useTheme requires its provider", () => {
  expect(() => renderToStaticMarkup(<ThemeProbe />)).toThrow(
    "useTheme must be used within a ThemeProvider"
  );
});

test("server rendering uses the supplied default without browser globals", () => {
  expect(
    renderToStaticMarkup(
      <ThemeProvider defaultTheme="dark">
        <ThemeProbe />
      </ThemeProvider>
    )
  ).toBe("<output>dark</output>");
});
