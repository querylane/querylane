type Theme = "dark" | "light" | "system";

type ResolvedTheme = Exclude<Theme, "system">;

const isTheme = (value: string | null): value is Theme =>
  value === "dark" || value === "light" || value === "system";

export type { ResolvedTheme, Theme };

export { isTheme };
