import {
  type DescMessage,
  isMessage,
  type MessageShape,
  type MessageValidType,
} from "@bufbuild/protobuf";
import type { FieldMask } from "@bufbuild/protobuf/wkt";
import type { StandardSchemaV1 } from "@/lib/core/standard-schema";
import type { ProtoConversionOptions } from "../conversion/options.js";
import { formValuesToProto } from "../conversion/write.js";
import { protoPathToFormPath } from "../proto-error-path.js";
import { getFormConversionIssues } from "./conversion-checks.js";
import { type NormalizedProtoIssue, normalizeIssuePath } from "./issue.js";

type NormalizedProtoValidationResult<Output> =
  | StandardSchemaV1.SuccessResult<Output>
  | { readonly issues: readonly NormalizedProtoIssue[] };

interface ProtoValidationContext {
  validationMask?: FieldMask | undefined;
}

function toFailureResult(error: unknown) {
  return {
    issues: [
      {
        message:
          error instanceof Error
            ? error.message
            : "Failed to validate protobuf form values.",
        path: [],
      },
    ],
  } satisfies {
    readonly issues: readonly NormalizedProtoIssue[];
  };
}

function normalizeValidationResult<Desc extends DescMessage>({
  desc,
  values,
  validationResult,
  fallbackValue,
  context,
}: {
  desc: Desc;
  values: Record<string, unknown>;
  validationResult: StandardSchemaV1.Result<MessageValidType<Desc>>;
  fallbackValue: MessageShape<Desc>;
  context: ProtoValidationContext;
}) {
  if (validationResult.issues) {
    const issues = filterValidationIssues(
      desc,
      validationResult.issues.map((issue) => ({
        message: issue.message,
        path: normalizeIssuePath(desc, issue, values),
      })),
      context.validationMask
    );

    if (issues.length === 0) {
      return { value: fallbackValue } satisfies NormalizedProtoValidationResult<
        MessageShape<Desc>
      >;
    }

    return {
      issues,
    } satisfies NormalizedProtoValidationResult<MessageShape<Desc>>;
  }

  if (!isMessage(validationResult.value, desc)) {
    return toFailureResult(
      new TypeError("Validation returned a different protobuf message type")
    );
  }

  return {
    value: validationResult.value,
  } satisfies NormalizedProtoValidationResult<MessageShape<Desc>>;
}

function filterValidationIssues(
  desc: DescMessage,
  issues: readonly NormalizedProtoIssue[],
  validationMask?: FieldMask
) {
  if (!validationMask || validationMask.paths.includes("*")) {
    return issues;
  }

  const formPaths = validationMask.paths.flatMap((path) => {
    const formPath = protoPathToFormPath(desc, path);

    return formPath !== null && formPath !== "" ? [formPath] : [];
  });

  return issues.filter((issue) => {
    if (issue.path.length === 0) {
      return true;
    }

    const issuePath = issue.path.join(".");

    return formPaths.some(
      (formPath) =>
        issuePath === formPath ||
        issuePath.startsWith(`${formPath}.`) ||
        formPath.startsWith(`${issuePath}.`)
    );
  });
}

function validateFormValuesAgainstProtoSchema<Desc extends DescMessage>({
  desc,
  values,
  schema,
  options = {},
  source,
  context = {},
}: {
  desc: Desc;
  values: Record<string, unknown>;
  schema: StandardSchemaV1<MessageShape<Desc>, MessageValidType<Desc>>;
  options?: ProtoConversionOptions;
  source?: MessageShape<Desc> | undefined;
  context?: ProtoValidationContext;
}) {
  try {
    const conversionIssues = filterValidationIssues(
      desc,
      getFormConversionIssues(desc, values),
      context.validationMask
    );

    if (conversionIssues.length > 0) {
      return { issues: conversionIssues } satisfies
        | NormalizedProtoValidationResult<MessageShape<Desc>>
        | Promise<NormalizedProtoValidationResult<MessageShape<Desc>>>;
    }

    const message = formValuesToProto({ desc, values, source, options });
    const validationResult = schema["~standard"].validate(message);

    if (validationResult instanceof Promise) {
      return validationResult
        .then((result) =>
          normalizeValidationResult({
            desc,
            values,
            validationResult: result,
            fallbackValue: message,
            context,
          })
        )
        .catch((error: unknown) => toFailureResult(error));
    }

    return normalizeValidationResult({
      desc,
      values,
      validationResult,
      fallbackValue: message,
      context,
    });
  } catch (error) {
    return toFailureResult(error);
  }
}

export {
  type NormalizedProtoValidationResult,
  type ProtoValidationContext,
  validateFormValuesAgainstProtoSchema,
};
