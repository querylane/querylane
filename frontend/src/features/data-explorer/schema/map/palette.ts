const SCHEMA_TONES = [
  "chart-1",
  "success",
  "chart-4",
  "chart-2",
  "chart-5",
] as const;

type SchemaMapTone = (typeof SCHEMA_TONES)[number];

function schemaToneAt(index: number) {
  return SCHEMA_TONES[index % SCHEMA_TONES.length] ?? "chart-1";
}

export type { SchemaMapTone };

export { schemaToneAt };
