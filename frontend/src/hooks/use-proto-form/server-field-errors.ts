import type { DescMessage } from "@bufbuild/protobuf";
import type { ConnectError } from "@connectrpc/connect";
import { extractFieldViolations } from "../../lib/protobuf-provider/format-error.js";
import { humanizeServerFieldError } from "../../lib/protobuf-provider/humanize-validation-error.js";
import type { FormErrorMessage } from "../../lib/protobuf-provider/map-error-target.js";
import { formErrorTarget } from "../../lib/protobuf-provider/map-error-target.js";
import { protoPathToFormPath } from "./proto-error-path.js";

const collectServerFieldErrors = (
  schema: DescMessage,
  error: ConnectError,
  pathPrefixes: readonly string[]
) => {
  const unmapped: {
    field: string;
    description: string;
  }[] = [];

  const fieldMessages = new Map<string, FormErrorMessage[]>();

  for (const violation of extractFieldViolations(error)) {
    const bare = stripPrefix(violation.field, pathPrefixes);
    const formPath = protoPathToFormPath(schema, bare);

    if (!(formPath !== null && formPath !== "")) {
      unmapped.push(violation);

      continue;
    }

    const mapField = schema.fields.find(
      (field) =>
        field.fieldKind === "map" && formPath.startsWith(`${field.localName}.`)
    );

    const segments = mapField
      ? [mapField.localName, formPath.slice(mapField.localName.length + 1)]
      : [formPath];

    const { path, criterion } = formErrorTarget(schema, segments);

    fieldMessages.set(path, [
      ...(fieldMessages.get(path) ?? []),
      { message: humanizeServerFieldError(violation.description), criterion },
    ]);
  }

  return { fieldMessages, unmapped };
};

const stripPrefix = (field: string, prefixes: readonly string[]) => {
  for (const prefix of prefixes) {
    if (!prefix) {
      continue;
    }

    const withDot = `${prefix}.`;

    if (field.startsWith(withDot)) {
      return field.slice(withDot.length);
    }
  }

  return field;
};

export { collectServerFieldErrors };
