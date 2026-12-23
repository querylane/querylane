import "./browser-test.setup.css";
import "./rstest.console.setup";

const browserTheme =
  import.meta.env.PUBLIC_TEST_BROWSER_THEME === "dark" ? "dark" : "light";

document.documentElement.classList.remove("light", "dark");

document.documentElement.classList.add(browserTheme);

Object.assign(document.documentElement.dataset, {
  visualTheme: browserTheme,
  testMotion: "reduced",
});

document.documentElement.style.colorScheme = browserTheme;
