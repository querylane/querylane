import type { ValidatorOptions } from "@bufbuild/protovalidate";
import type { EmptyRepeatedStringPolicy } from "@/lib/core/field-model";
import type { ProtoformMessageFormatter } from "../../core/messages.js";

interface ProtoConversionOptions {
  emptyRepeatedStringPolicies?:
    | Readonly<Record<string, EmptyRepeatedStringPolicy>>
    | undefined;
}

interface ProtoFormOptions extends ValidatorOptions, ProtoConversionOptions {
  formatMessage?: ProtoformMessageFormatter | undefined;
}

export type { ProtoConversionOptions, ProtoFormOptions };
