type LogValue = string | number | boolean | bigint | null | undefined;

type LogPayload = Record<string, unknown> | undefined;

const ignoreLog = (_message: string, _payload?: LogPayload) => null;

const logger = {
  debug: ignoreLog,
  error: ignoreLog,
  fmt: (strings: readonly string[], ...values: LogValue[]) =>
    strings.reduce(
      (result, part, index) => result + part + String(values[index] ?? ""),
      ""
    ),
  info: ignoreLog,
  trace: ignoreLog,
  warn: ignoreLog,
};

const captureException = (
  error: unknown,
  _context?: Record<string, unknown>
) => {
  globalThis.reportError?.(error);
};

export { captureException, logger };
