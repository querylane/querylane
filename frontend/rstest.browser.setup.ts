import "./browser-test.setup.css";
import "./rstest.console.setup";

const browserTheme =
  import.meta.env.PUBLIC_TEST_BROWSER_THEME === "dark" ? "dark" : "light";

document.documentElement.classList.remove("light", "dark");

document.documentElement.classList.add(browserTheme);

document.documentElement.dataset["visualTheme"] = browserTheme;
document.documentElement.dataset["testMotion"] = "reduced";

document.documentElement.style.colorScheme = browserTheme;
