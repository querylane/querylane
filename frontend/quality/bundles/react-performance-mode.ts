type ReactCompilerMode = "annotation" | "infer";

interface ResolveReactPerformanceModeOptions {
  env: Readonly<Record<string, string | undefined>>;
  isProduction: boolean;
}

interface ReactPerformanceMode {
  buildCacheKey: string;
  compiler: {
    compilationMode: ReactCompilerMode;
    panicThreshold: "none";
    target: "19";
  };
  reactScanEnabled: boolean;
}

const resolveCompilerMode = (value: string | undefined) => {
  const mode = (value ?? "") || "infer";

  if (mode === "annotation" || mode === "infer") {
    return mode;
  }

  throw new Error(
    'QUERYLANE_REACT_COMPILER_MODE must be "annotation" or "infer"'
  );
};

const resolveReactPerformanceMode = ({
  env,
  isProduction,
}: ResolveReactPerformanceModeOptions) => {
  const { QUERYLANE_REACT_COMPILER_MODE: mode, QUERYLANE_REACT_SCAN: scan } =
    env;

  const compilerMode = resolveCompilerMode(mode);
  const reactScanEnabled = scan === "1";

  if (reactScanEnabled && isProduction) {
    throw new Error(
      "React Scan is local-development tooling and cannot be included in a production build"
    );
  }

  return {
    buildCacheKey: `react-compiler-${compilerMode}`,
    compiler: {
      compilationMode: compilerMode,
      panicThreshold: "none",
      target: "19",
    },
    reactScanEnabled,
  } satisfies ReactPerformanceMode;
};

export { resolveReactPerformanceMode };
