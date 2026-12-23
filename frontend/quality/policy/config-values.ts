import { z } from "zod";

const SCOPED_PATTERN = /^\.\//u;

const artifactDirectories = [
  ".git",
  ".cache",
  ".next",
  ".nyc_output",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "opensrc",
  "out",
  "playwright-report",
  "test-results",
];

const generatedScopes = new Set(["src/protogen/**", "src/routeTree.gen.ts"]);

const recordSchema = z.record(z.string(), z.unknown());

const recordAt = (record: Record<string, unknown>, key: string) => {
  const value = record[key];

  return value === undefined ? {} : recordSchema.parse(value);
};

const strings = (value: unknown) => z.array(z.string()).parse(value ?? []);

export {
  artifactDirectories,
  generatedScopes,
  recordAt,
  recordSchema,
  SCOPED_PATTERN,
  strings,
};
