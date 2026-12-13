import { relative, resolve } from "node:path";
import type { Context } from "./syntax.ts";

const testFile = /\.(?:test|spec|unit|integration|browser|e2e)\.[cm]?[jt]sx?$/u;

const testSupport =
  /(?:^|\/)(?:test|test-support|e2e)\/|\.(?:test|spec|test-utils|fixture)(?:\.[cm]?[jt]sx?)?$/u;

const frontendDirectory = /^frontend\//u;

function projectPath(context: Context) {
  const filename = resolve(context.cwd, context.filename);

  return relative(context.cwd, filename)
    .replaceAll("\\", "/")
    .replace(frontendDirectory, "");
}

export { projectPath, testFile, testSupport };
