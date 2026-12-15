type UnexpectedConsoleIssueLevel = "error" | "warn";

interface UnexpectedConsoleIssue {
  args: readonly unknown[];
  level: UnexpectedConsoleIssueLevel;
}

interface ConsoleIssueGuardState {
  afterEachInstalled: boolean;
  installed: boolean;
  issues: UnexpectedConsoleIssue[];
  originalError: Console["error"];
  originalWarn: Console["warn"];
}

type RegisterAfterEach = (callback: () => void) => void;

const stateKey = Symbol.for("querylane.test.console-issue-guard");

const isConsoleIssueGuardState = (
  value: unknown
): value is ConsoleIssueGuardState =>
  typeof value === "object" &&
  value !== null &&
  "afterEachInstalled" in value &&
  "installed" in value &&
  "issues" in value &&
  "originalError" in value &&
  "originalWarn" in value;

const getTestConsole = () => {
  const testConsole = Reflect.get(globalThis, "console");

  if (
    typeof testConsole === "object" &&
    testConsole !== null &&
    "error" in testConsole &&
    "warn" in testConsole
  ) {
    return testConsole;
  }

  throw new Error("Expected the test environment to provide a global console.");
};

const getConsoleIssueGuardState = () => {
  const existingState: unknown = Reflect.get(globalThis, stateKey);

  if (isConsoleIssueGuardState(existingState)) {
    return existingState;
  }

  const testConsole = getTestConsole();

  const state: ConsoleIssueGuardState = {
    afterEachInstalled: false,
    installed: false,
    issues: [],
    originalError: testConsole.error.bind(testConsole),
    originalWarn: testConsole.warn.bind(testConsole),
  };

  Reflect.set(globalThis, stateKey, state);

  return state;
};

const formatConsoleArgument = (argument: unknown) => {
  if (argument instanceof Error) {
    return argument.stack ?? `${argument.name}: ${argument.message}`;
  }

  if (typeof argument === "string") {
    return argument;
  }

  const serialized: unknown = JSON.stringify(argument);

  return typeof serialized === "string" ? serialized : String(argument);
};

const formatUnexpectedConsoleIssues = (
  issues: readonly UnexpectedConsoleIssue[]
) => {
  const formattedIssues = issues.map(
    ({ args, level }) =>
      `console.${level}: ${args.map((value) => formatConsoleArgument(value)).join(" ")}`
  );

  return [
    "Unexpected console output during test run.",
    "Assert deliberate console output in the specific test without replacing console behavior.",
    ...formattedIssues,
  ].join("\n");
};

const consumeObservedConsoleError = (
  match: string | ((value: unknown) => boolean)
) => {
  const { issues } = getConsoleIssueGuardState();

  const index = issues.findIndex(
    ({ args, level }) =>
      level === "error" &&
      args.length === 1 &&
      (typeof match === "string" ? args[0] === match : match(args[0]))
  );

  if (index === -1) {
    return false;
  }

  issues.splice(index, 1);

  return true;
};

const installUnexpectedConsoleIssueGuard = (
  registerAfterEach: RegisterAfterEach,
  registerAfterAll: RegisterAfterEach
) => {
  const state = getConsoleIssueGuardState();

  if (!state.installed) {
    const testConsole = getTestConsole();

    testConsole.warn = (...args: unknown[]) => {
      state.issues.push({ args, level: "warn" });

      state.originalWarn("[console.warn]", ...args);
    };

    testConsole.error = (...args: unknown[]) => {
      state.issues.push({ args, level: "error" });

      state.originalError("[console.error]", ...args);
    };

    state.installed = true;
  }

  if (state.afterEachInstalled) {
    return;
  }

  state.afterEachInstalled = true;

  const assertNoUnexpectedConsoleIssues = () => {
    const issues = state.issues.splice(0);

    if (issues.length > 0) {
      throw new Error(formatUnexpectedConsoleIssues(issues));
    }
  };

  registerAfterEach(assertNoUnexpectedConsoleIssues);

  registerAfterAll(assertNoUnexpectedConsoleIssues);
};

const reportTestRuntimeError = (error: unknown) => {
  getTestConsole().error(error);
};

export type { RegisterAfterEach, UnexpectedConsoleIssue };

export {
  consumeObservedConsoleError,
  formatUnexpectedConsoleIssues,
  installUnexpectedConsoleIssueGuard,
  reportTestRuntimeError,
};
