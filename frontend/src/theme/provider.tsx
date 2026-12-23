"use client";

import { createColorScheme, createLocalStorage } from "@ui-sdk/core";
import { usePreference } from "@ui-sdk/react/preferences";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { useMountResource } from "@/hooks/use-mount-resource";
import type { ThemeProviderState } from "@/theme/context";
import { ThemeProviderContext } from "@/theme/context";
import type { ResolvedTheme, Theme } from "@/theme/types";

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
}

const useThemeProviderState = (defaultTheme: Theme, storageKey: string) => {
  const colorScheme = useMountResource(() =>
    createColorScheme({
      defaultValue: defaultTheme,
      initial: "light",
      storage: createLocalStorage(storageKey),
    })
  );

  const preference = usePreference(colorScheme);
  const theme = preference.value;

  const resolvedTheme: ResolvedTheme =
    preference.resolved === "dark" ? "dark" : "light";

  const applyThemeToDom = function applyThemeToDom() {
    const root = globalThis.window.document.documentElement;

    root.classList.remove("light", "dark");

    root.classList.add(resolvedTheme);

    root.style.colorScheme = resolvedTheme;
  };

  useEffect(applyThemeToDom, [resolvedTheme]);

  const value: ThemeProviderState = {
    resolvedTheme,
    setTheme: (nextTheme) => {
      colorScheme.set(nextTheme);
    },
    theme,
  };

  return value;
};

const ThemeProvider = ({
  children,
  defaultTheme = "system",
  storageKey = "querylane-ui-theme",
  ...props
}: ThemeProviderProps) => {
  const value = useThemeProviderState(defaultTheme, storageKey);

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
};

export type { ResolvedTheme, Theme } from "@/theme/types";

export { ThemeProvider };
