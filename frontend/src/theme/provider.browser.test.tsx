import { page } from "@rstest/browser";
import { render } from "@rstest/browser-react";
import { afterEach, beforeEach, expect, test } from "@rstest/core";
import { Button } from "@/components/ui/buttons/button";
import { useTheme } from "@/theme/context";
import { ThemeProvider } from "@/theme/provider";

const STORAGE_KEY = "querylane-ui-theme";
const CUSTOM_KEY = "custom-theme";

const ThemeProbe = () => {
  const { resolvedTheme, setTheme, theme } = useTheme();

  const chooseDarkMode = () => {
    setTheme("dark");
  };

  const chooseSystemMode = () => {
    setTheme("system");
  };

  return (
    <>
      <output aria-label="Theme">{theme}</output>
      <output aria-label="Resolved theme">{resolvedTheme}</output>
      <Button onClick={chooseDarkMode} type="button">
        Dark
      </Button>
      <Button onClick={chooseSystemMode} type="button">
        System
      </Button>
    </>
  );
};

const clearPreferences = () => {
  localStorage.removeItem(STORAGE_KEY);

  localStorage.removeItem(CUSTOM_KEY);
};

beforeEach(clearPreferences);

afterEach(clearPreferences);

const expectTheme = async (choice: string, resolved: string) => {
  await expect
    .element(page.getByRole("status", { name: "Theme", exact: true }))
    .toHaveText(choice);

  await expect
    .element(page.getByRole("status", { name: "Resolved theme" }))
    .toHaveText(resolved);

  expect(document.documentElement.classList.contains(resolved)).toBe(true);
  expect(document.documentElement.style.colorScheme).toBe(resolved);
};

test("restores the saved theme and follows preferences from another document", async () => {
  localStorage.setItem(STORAGE_KEY, "dark");

  await render(
    <ThemeProvider>
      <ThemeProbe />
    </ThemeProvider>
  );

  await expectTheme("dark", "dark");

  const otherTab = document.createElement("iframe");

  otherTab.title = "Another Querylane document";
  otherTab.hidden = true;

  document.body.append(otherTab);

  try {
    const storage = otherTab.contentWindow?.localStorage;

    if (!storage) {
      throw new Error("Expected same-origin storage in the second document");
    }

    storage.setItem(STORAGE_KEY, "light");

    await expectTheme("light", "light");

    expect(document.documentElement.classList.contains("dark")).toBe(false);
  } finally {
    otherTab.remove();
  }
});

test("keeps system mode selected and resolves the browser color preference", async () => {
  const browserTheme = import.meta.env.PUBLIC_TEST_BROWSER_THEME;

  if (browserTheme !== "light" && browserTheme !== "dark") {
    throw new Error("Expected a configured browser color scheme");
  }

  await render(
    <ThemeProvider>
      <ThemeProbe />
    </ThemeProvider>
  );

  await expectTheme("system", browserTheme);

  await page.getByRole("button", { name: "Dark" }).click();

  expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");

  await page.getByRole("button", { name: "System" }).click();

  expect(localStorage.getItem(STORAGE_KEY)).toBe("system");

  await expectTheme("system", browserTheme);
});

test("ignores invalid saved preferences and preserves a custom storage key", async () => {
  localStorage.setItem(CUSTOM_KEY, "invalid");

  await render(
    <ThemeProvider defaultTheme="light" storageKey={CUSTOM_KEY}>
      <ThemeProbe />
    </ThemeProvider>
  );

  await expectTheme("light", "light");

  await page.getByRole("button", { name: "Dark" }).click();

  expect(localStorage.getItem(CUSTOM_KEY)).toBe("dark");
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});
