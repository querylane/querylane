interface PostgresArrayItem {
  display: string;
  isNull: boolean;
}

type PostgresArrayParseResult =
  { items: PostgresArrayItem[]; ok: true } | { items?: undefined; ok: false };

interface ArrayScanState {
  buffer: string;
  depth: number;
  inQuotes: boolean;
  items: PostgresArrayItem[];
  itemWasQuoted: boolean;
}

const normalizeArrayItem = (rawItem: string, wasQuoted: boolean) => {
  if (!wasQuoted && rawItem === "NULL") {
    return { display: "NULL", isNull: true } satisfies PostgresArrayItem;
  }

  return { display: rawItem, isNull: false } satisfies PostgresArrayItem;
};

const pushArrayItem = (state: ArrayScanState) => {
  state.items.push(normalizeArrayItem(state.buffer, state.itemWasQuoted));

  state.buffer = "";
  state.itemWasQuoted = false;
};

const consumeEscapedCharacter = (
  input: string,
  index: number,
  state: ArrayScanState
) => {
  const isEscape = state.inQuotes && input.charAt(index) === "\\";
  const next = isEscape ? input.charAt(index + 1) : "";

  if (next !== "") {
    state.buffer += next;

    return index + 1;
  }

  return isEscape ? index : undefined;
};

const consumeQuote = (char: string, state: ArrayScanState) => {
  if (char !== '"') {
    return false;
  }

  state.inQuotes = !state.inQuotes;
  state.itemWasQuoted = true;

  return true;
};

const updateNestedArrayDepth = (char: string, state: ArrayScanState) => {
  if (state.inQuotes) {
    return true;
  }

  if (char === "{") {
    state.depth += 1;

    return true;
  }

  if (char !== "}") {
    return true;
  }

  state.depth -= 1;

  return state.depth >= 0;
};

const isArrayItemSeparator = (char: string, state: ArrayScanState) =>
  !state.inQuotes && state.depth === 0 && char === ",";

const hasUnclosedArrayItem = (state: ArrayScanState) =>
  state.inQuotes || state.depth !== 0;

const scanArrayItems = (inner: string) => {
  const state: ArrayScanState = {
    buffer: "",
    depth: 0,
    inQuotes: false,
    items: [],
    itemWasQuoted: false,
  };

  for (let index = 0; index < inner.length; index += 1) {
    const escapedIndex = consumeEscapedCharacter(inner, index, state);

    if (escapedIndex !== undefined) {
      index = escapedIndex;

      continue;
    }

    const char = inner.charAt(index);

    if (consumeQuote(char, state)) {
      continue;
    }

    if (!updateNestedArrayDepth(char, state)) {
      return { ok: false } satisfies PostgresArrayParseResult;
    }

    if (isArrayItemSeparator(char, state)) {
      pushArrayItem(state);

      continue;
    }

    state.buffer += char;
  }

  if (hasUnclosedArrayItem(state)) {
    return { ok: false } satisfies PostgresArrayParseResult;
  }

  pushArrayItem(state);

  return { items: state.items, ok: true } satisfies PostgresArrayParseResult;
};

const parsePostgresArrayLiteral = (raw: string) => {
  if (!(raw.startsWith("{") && raw.endsWith("}"))) {
    return { ok: false } satisfies PostgresArrayParseResult;
  }

  const inner = raw.slice(1, -1);

  if (inner === "") {
    return { items: [], ok: true } satisfies PostgresArrayParseResult;
  }

  return scanArrayItems(inner);
};

const keyPostgresArrayItems = (items: PostgresArrayItem[]) => {
  const countsByIdentity = new Map<string, number>();

  return items.map((item, zeroBasedPosition) => {
    const identity = `${item.isNull ? "null" : "value"}:${item.display}`;
    const occurrence = countsByIdentity.get(identity) ?? 0;

    countsByIdentity.set(identity, occurrence + 1);

    return {
      item,
      key: `${identity}:${occurrence}`,
      position: zeroBasedPosition + 1,
    };
  });
};

export { keyPostgresArrayItems, parsePostgresArrayLiteral };
