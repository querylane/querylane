import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";
import { captureException } from "@/lib/diagnostics";

const ONE_SECOND_MS = 1000;

const ONE_MINUTE_MS = 60_000;

const ONE_HOUR_MS = 3_600_000;

const ONE_DAY_MS = 86_400_000;

const MIN_REFRESH_INTERVAL_MS = ONE_MINUTE_MS;

const MAX_REFRESH_INTERVAL_MS = ONE_DAY_MS;

type RefreshIntervalMs = number | null;

interface RefreshSettingsState {
  refreshIntervalMs: RefreshIntervalMs;
  setRefreshIntervalMs: (next: RefreshIntervalMs) => void;
}

type RefreshIntervalParseResult =
  | { errors: string[]; intervalMs?: never; ok: false }
  | { errors?: never; intervalMs: RefreshIntervalMs; ok: true };

const REFRESH_OFF_VALUES = new Set(["manual", "never", "none", "off"]);

const DURATION_INPUT_PATTERN =
  /^(?:every\s+|in\s+)?(?<amount>\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?<unit>milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d)$/iu;

const UNIT_ONLY_DURATION_INPUT_PATTERN =
  /^(?:every|each)\s+(?<unit>seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d)$/iu;

const DURATION_PREFIX_PATTERN = /^(?:every|in)\s+/iu;

const NUMBER_WORD_VALUE_OFFSET = 1;

const NUMBER_WORDS: readonly string[] = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRefreshIntervalMs(value: unknown): value is RefreshIntervalMs {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isFinite(value) &&
      Number.isInteger(value) &&
      value >= MIN_REFRESH_INTERVAL_MS &&
      value <= MAX_REFRESH_INTERVAL_MS)
  );
}

function normalizeRefreshIntervalMs(value: unknown) {
  return isRefreshIntervalMs(value) ? value : null;
}

const memoryRefreshSettingsStorage = new Map<string, string>();

const FALLBACK_REFRESH_SETTINGS_STORAGE: StateStorage = {
  getItem: (name) => memoryRefreshSettingsStorage.get(name) ?? null,
  removeItem: (name) => {
    memoryRefreshSettingsStorage.delete(name);
  },
  setItem: (name, value) => {
    memoryRefreshSettingsStorage.set(name, value);
  },
};

function getRefreshSettingsStorage() {
  if (globalThis.window === undefined) {
    return FALLBACK_REFRESH_SETTINGS_STORAGE;
  }

  try {
    return globalThis.window.localStorage ?? FALLBACK_REFRESH_SETTINGS_STORAGE;
  } catch (error) {
    captureException(error);

    return FALLBACK_REFRESH_SETTINGS_STORAGE;
  }
}

function durationUnitToMs(unit: string) {
  const normalized = unit.toLowerCase();

  if (
    ["millisecond", "milliseconds", "msec", "msecs", "ms"].includes(normalized)
  ) {
    return 1;
  }

  if (["second", "seconds", "sec", "secs", "s"].includes(normalized)) {
    return ONE_SECOND_MS;
  }

  if (["minute", "minutes", "min", "mins", "m"].includes(normalized)) {
    return ONE_MINUTE_MS;
  }

  if (["hour", "hours", "hr", "hrs", "h"].includes(normalized)) {
    return ONE_HOUR_MS;
  }

  if (["day", "days", "d"].includes(normalized)) {
    return ONE_DAY_MS;
  }

  return 0;
}

function parseDurationAmount(value: string) {
  const parsed = Number(value);

  if (!Number.isNaN(parsed)) {
    return parsed;
  }

  const wordIndex = NUMBER_WORDS.indexOf(value.toLowerCase());

  return wordIndex === -1 ? Number.NaN : wordIndex + NUMBER_WORD_VALUE_OFFSET;
}

function validateRefreshIntervalMs(intervalMs: number) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    return {
      errors: ["Enter a future interval."],
      ok: false,
    } satisfies RefreshIntervalParseResult;
  }

  const roundedMs = Math.round(intervalMs);

  if (roundedMs < MIN_REFRESH_INTERVAL_MS) {
    return {
      errors: ["Choose an interval of at least 1 minute."],
      ok: false,
    } satisfies RefreshIntervalParseResult;
  }

  if (roundedMs > MAX_REFRESH_INTERVAL_MS) {
    return {
      errors: ["Choose an interval of 24 hours or less."],
      ok: false,
    } satisfies RefreshIntervalParseResult;
  }

  return {
    intervalMs: roundedMs,
    ok: true,
  } satisfies RefreshIntervalParseResult;
}

function parseDurationInput(input: string) {
  const durationInput = input.replace(DURATION_PREFIX_PATTERN, "");

  const match =
    UNIT_ONLY_DURATION_INPUT_PATTERN.exec(input) ??
    DURATION_INPUT_PATTERN.exec(durationInput);

  const groups = match?.groups;

  if (!groups) {
    return null;
  }

  const amountToken = groups["amount"] ?? "1";
  const unitToken = groups["unit"];

  if (amountToken === undefined || unitToken === undefined) {
    return {
      errors: ["Enter a valid refresh interval."],
      ok: false,
    } satisfies RefreshIntervalParseResult | null;
  }

  const amount = parseDurationAmount(amountToken);
  const unitMs = durationUnitToMs(unitToken);

  if (Number.isNaN(amount) || unitMs === 0) {
    return {
      errors: ["Enter a valid refresh interval."],
      ok: false,
    } satisfies RefreshIntervalParseResult | null;
  }

  return validateRefreshIntervalMs(amount * unitMs);
}

async function parseChronoInput(input: string, now: Date) {
  const { casual } = await import("chrono-node/en");

  const parsedDate = casual.parseDate(input, now);

  if (!parsedDate) {
    return null;
  }

  const intervalMs = parsedDate.getTime() - now.getTime();
  const validation = validateRefreshIntervalMs(intervalMs);

  if (!validation.ok) {
    return validation;
  }

  return validateRefreshIntervalMs(
    Math.round(intervalMs / ONE_MINUTE_MS) * ONE_MINUTE_MS
  );
}

async function parseRefreshIntervalInput(input: string, now = new Date()) {
  const trimmed = input.trim();

  if (trimmed.length === 0) {
    return {
      errors: ["Enter a refresh interval or turn auto refresh off."],
      ok: false,
    } satisfies RefreshIntervalParseResult;
  }

  const normalized = trimmed.toLowerCase();

  if (REFRESH_OFF_VALUES.has(normalized)) {
    return { intervalMs: null, ok: true } satisfies RefreshIntervalParseResult;
  }

  const durationResult = parseDurationInput(trimmed);

  if (durationResult) {
    return durationResult;
  }

  const chronoResult = await parseChronoInput(trimmed, now);

  if (chronoResult) {
    return chronoResult;
  }

  return {
    errors: ['Use a natural time like "every 5 minutes" or "in 15 minutes".'],
    ok: false,
  } satisfies RefreshIntervalParseResult;
}

const useRefreshSettingsStore = create<RefreshSettingsState>()(
  persist(
    (set) => ({
      refreshIntervalMs: null,
      setRefreshIntervalMs: (next) => {
        set({ refreshIntervalMs: normalizeRefreshIntervalMs(next) });
      },
    }),
    {
      merge: (persisted, current) => {
        if (!isObjectRecord(persisted)) {
          return current;
        }

        return {
          ...current,
          refreshIntervalMs: normalizeRefreshIntervalMs(
            persisted["refreshIntervalMs"]
          ),
        };
      },
      name: "querylane-refresh-settings",
      partialize: (state) => ({
        refreshIntervalMs: state.refreshIntervalMs,
      }),
      storage: createJSONStorage(getRefreshSettingsStorage),
      version: 1,
    }
  )
);

export type { RefreshIntervalMs };

export { parseRefreshIntervalInput, useRefreshSettingsStore };
