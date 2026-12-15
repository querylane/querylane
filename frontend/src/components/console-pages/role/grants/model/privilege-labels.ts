import { isNonEmptyString } from "@/lib/value-guards";

const ABBR_FALLBACK_LENGTH = 3;

const PRIV_ABBR: Record<string, string> = {
  CONNECT: "CON",
  CREATE: "CRT",
  DELETE: "DEL",
  EXECUTE: "EXE",
  INSERT: "INS",
  MAINTAIN: "MNT",
  REFERENCES: "REF",
  SELECT: "SEL",
  TEMPORARY: "TMP",
  TRIGGER: "TRG",
  TRUNCATE: "TRN",
  UPDATE: "UPD",
  USAGE: "USE",
};

const PRIV_DESCRIPTION: Record<string, string> = {
  CONNECT: "connect to the database",
  CREATE: "create objects",
  DELETE: "remove rows",
  EXECUTE: "call the function",
  INSERT: "add rows",
  MAINTAIN: "VACUUM, ANALYZE, REINDEX",
  REFERENCES: "create foreign keys",
  SELECT: "read rows",
  TEMPORARY: "create temporary tables",
  TRIGGER: "create triggers",
  TRUNCATE: "empty the table",
  UPDATE: "modify rows",
  USAGE: "use the schema or sequence",
};

const privAbbr = (name: string) =>
  PRIV_ABBR[name] ?? name.slice(0, ABBR_FALLBACK_LENGTH);

const privTooltip = (name: string) => {
  const description = PRIV_DESCRIPTION[name];

  return isNonEmptyString(description) ? `${name} — ${description}` : name;
};

type PrivTone = "read" | "write" | "destructive" | "create" | "default";

const privTone = (name: string) => {
  if (
    name === "SELECT" ||
    name === "USAGE" ||
    name === "CONNECT" ||
    name === "EXECUTE"
  ) {
    return "read";
  }

  if (
    name === "INSERT" ||
    name === "UPDATE" ||
    name === "REFERENCES" ||
    name === "TRIGGER" ||
    name === "TEMPORARY" ||
    name === "MAINTAIN"
  ) {
    return "write";
  }

  if (name === "DELETE" || name === "TRUNCATE") {
    return "destructive";
  }

  if (name === "CREATE") {
    return "create";
  }

  return "default";
};

const PRIV_TONE_CLASS: Record<PrivTone, string> = {
  create:
    "border-permission-500/30 bg-permission-500/10 text-permission-700 dark:text-permission-300",
  default: "border-border bg-muted text-foreground",
  destructive:
    "border-negative-500/30 bg-negative-500/10 text-negative-700 dark:text-negative-400",
  read: "border-positive-500/30 bg-positive-500/10 text-positive-700 dark:text-positive-400",
  write:
    "border-warning-500/30 bg-warning-500/10 text-warning-700 dark:text-warning-400",
};

export type { PrivTone };

export { PRIV_TONE_CLASS, privAbbr, privTone, privTooltip };
