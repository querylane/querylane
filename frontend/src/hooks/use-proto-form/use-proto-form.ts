import type {
  DescMessage,
  MessageInitShape,
  MessageShape,
} from "@bufbuild/protobuf";
import { create, isMessage } from "@bufbuild/protobuf";
import type { FieldMask } from "@bufbuild/protobuf/wkt";
import { ConnectError } from "@connectrpc/connect";
import { useEffect, useRef, useState } from "react";
import type {
  DefaultValues,
  FieldPath,
  UseFormProps,
  UseFormReturn,
} from "react-hook-form";
import { get as getFormValue, useForm } from "react-hook-form";
import { isNonEmptyString, isRecord } from "@/lib/value-guards";
import type { ConnectErrorContext } from "../../lib/protobuf-provider/connect-error-context.js";
import { extractConnectErrorContext } from "../../lib/protobuf-provider/connect-error-context.js";
import type {
  ProtoConversionOptions,
  ProtoFormOptions,
} from "../../lib/protobuf-provider/conversion/options.js";
import { protoToFormValues } from "../../lib/protobuf-provider/conversion/read.js";
import { formValuesToProto } from "../../lib/protobuf-provider/conversion/write.js";
import { createUpdateMask as createDirtyUpdateMask } from "../../lib/protobuf-provider/field-mask.js";
import type { ProtoFormShape } from "../../lib/protobuf-provider/form-values.js";
import type { ModifiedFieldTree } from "./modified-paths.js";
import { clearModifiedPath, setModifiedPath } from "./modified-paths.js";
import { createProtoResolver } from "./proto-resolver.js";
import { collectServerFieldErrors } from "./server-field-errors.js";

type ProtoValidationScope = "all" | "modified-fields";

interface UseProtoFormOptions<Desc extends DescMessage>
  extends Omit<
    UseFormProps<ProtoFormShape<Desc>, unknown, MessageShape<Desc>>,
    "resolver" | "defaultValues"
  > {
  defaultValues?:
    | UseFormProps<
        ProtoFormShape<Desc>,
        unknown,
        MessageShape<Desc>
      >["defaultValues"]
    | MessageShape<Desc>
    | (() => Promise<MessageShape<Desc>>);
  emptyRepeatedStringPolicies?: ProtoConversionOptions["emptyRepeatedStringPolicies"];
  formatMessage?: ProtoFormOptions["formatMessage"];
  serverPathPrefix?: string;
  serverPathPrefixes?: readonly string[];
  validationScope?: ProtoValidationScope;
}

type UseProtoFormReturn<Desc extends DescMessage> = Omit<
  UseFormReturn<ProtoFormShape<Desc>, unknown, MessageShape<Desc>>,
  "reset"
> & {
  reset: (
    values?:
      | Parameters<
          UseFormReturn<
            ProtoFormShape<Desc>,
            unknown,
            MessageShape<Desc>
          >["reset"]
        >[0]
      | MessageShape<Desc>,
    options?: Parameters<
      UseFormReturn<ProtoFormShape<Desc>, unknown, MessageShape<Desc>>["reset"]
    >[1]
  ) => void;
  createMessage: (
    values?: ProtoFormShape<Desc> | MessageShape<Desc>
  ) => MessageShape<Desc>;
  createUpdateMask: () => FieldMask;
  setServerErrors: (error: unknown) => {
    context: ConnectErrorContext;
    handled: boolean;
    unmapped: {
      field: string;
      description: string;
    }[];
  };
  serverErrorContext: ConnectErrorContext | undefined;
  clearServerErrorContext: () => void;
};

function normalizeFormValues<Desc extends DescMessage>(
  schema: Desc,
  values:
    | ProtoFormShape<Desc>
    | MessageShape<Desc>
    | DefaultValues<ProtoFormShape<Desc>>
): ProtoFormShape<Desc>;

function normalizeFormValues(schema: DescMessage, values: unknown) {
  if (isMessage(values, schema)) {
    return protoToFormValues(schema, values);
  }

  if (isRecord(values)) {
    return values;
  }

  throw new TypeError("Expected protobuf message or form values");
}

const withoutModifiedTracking = (
  suppressed: { current: boolean },
  reset: () => void
) => {
  const wasSuppressed = suppressed.current;

  suppressed.current = true;

  try {
    reset();
  } finally {
    suppressed.current = wasSuppressed;
  }
};

function useProtoForm<Desc extends DescMessage>(
  schema: Desc,
  options?: UseProtoFormOptions<Desc>
): UseProtoFormReturn<Desc>;

function useProtoForm(
  schema: DescMessage,
  options?: UseProtoFormOptions<DescMessage>
) {
  const {
    emptyRepeatedStringPolicies,
    formatMessage,
    serverPathPrefix,
    serverPathPrefixes = [],
    validationScope = "all",
    mode = "onChange",
    defaultValues: suppliedDefaults,
    ...rest
  } = options ?? {};

  const conversionOptions: ProtoFormOptions = {
    emptyRepeatedStringPolicies,
    formatMessage,
  };

  const pathPrefixes =
    serverPathPrefix !== undefined && serverPathPrefix !== ""
      ? [serverPathPrefix, ...serverPathPrefixes]
      : serverPathPrefixes;

  const sourceMessageRef = useRef(
    isMessage(suppliedDefaults, schema) ? suppliedDefaults : undefined
  );

  const defaultValues =
    typeof suppliedDefaults === "function"
      ? async () => {
          const values = await suppliedDefaults();

          if (isMessage(values, schema)) {
            sourceMessageRef.current = values;
          }

          return normalizeFormValues(schema, values);
        }
      : normalizeFormValues(schema, suppliedDefaults ?? {});

  const modifiedFieldsRef = useRef<ModifiedFieldTree>({});
  const suppressModifiedTrackingRef = useRef(false);

  const formRef = useRef<
    | UseFormReturn<
        ProtoFormShape<DescMessage>,
        unknown,
        MessageShape<DescMessage>
      >
    | undefined
  >(undefined);

  const form = useForm<
    ProtoFormShape<DescMessage>,
    unknown,
    MessageShape<DescMessage>
  >({
    ...rest,
    ...(suppliedDefaults === undefined ? {} : { defaultValues }),
    mode,
    resolver: async (values, context, resolverOptions) => {
      const source = sourceMessageRef.current;

      const validationMask =
        validationScope === "modified-fields"
          ? createDirtyUpdateMask({
              schema,
              dirtyFields: modifiedFieldsRef.current,
              currentValues: values,
              initialValues:
                formRef.current?.formState.defaultValues ?? suppliedDefaults,
            })
          : undefined;

      return await createProtoResolver({
        desc: schema,
        options: conversionOptions,
        source,
        validationMask,
      })(values, context, resolverOptions);
    },
  });

  const syncFormRef = function syncFormRef() {
    formRef.current = form;
  };

  useEffect(syncFormRef, [form]);

  const { defaultValues: initialValues, dirtyFields } = form.formState;

  const trackModifiedField = (path: string) => {
    if (
      validationScope === "modified-fields" &&
      !suppressModifiedTrackingRef.current
    ) {
      setModifiedPath(modifiedFieldsRef.current, path);
    }
  };

  const subscribeToModifiedFields = function subscribeToModifiedFields() {
    return validationScope === "modified-fields"
      ? form.subscribe({
          formState: { values: true },
          callback: ({ name }) => {
            if (
              isNonEmptyString(name) &&
              !suppressModifiedTrackingRef.current
            ) {
              setModifiedPath(modifiedFieldsRef.current, name);
            }
          },
        })
      : undefined;
  };

  useEffect(subscribeToModifiedFields, [form, validationScope]);

  const setValue: typeof form.setValue = (name, value, setValueOptions) => {
    trackModifiedField(name);

    form.setValue(name, value, setValueOptions);
  };

  const setValues: typeof form.setValues = (values, setValueOptions) => {
    const resolvedValues =
      typeof values === "function" ? values(form.getValues()) : values;

    for (const path of Object.keys(resolvedValues)) {
      trackModifiedField(path);
    }

    form.setValues(resolvedValues, setValueOptions);
  };

  const reset: UseProtoFormReturn<DescMessage>["reset"] = (
    values,
    keepStateOptions
  ) => {
    modifiedFieldsRef.current = {};

    withoutModifiedTracking(suppressModifiedTrackingRef, () => {
      const next =
        typeof values === "function" ? values(form.getValues()) : values;

      if (isMessage(next, schema)) {
        sourceMessageRef.current = next;
      }

      form.reset(
        next === undefined ? undefined : normalizeFormValues(schema, next),
        keepStateOptions
      );
    });
  };

  const resetField: typeof form.resetField = (name, resetFieldOptions) => {
    clearModifiedPath(modifiedFieldsRef.current, name);

    withoutModifiedTracking(suppressModifiedTrackingRef, () => {
      form.resetField(name, resetFieldOptions);

      restoreDefaultSection(form, name, resetFieldOptions);
    });
  };

  const createMessage = (
    values?: ProtoFormShape<DescMessage> | MessageShape<DescMessage>
  ) => {
    if (isMessage(values, schema)) {
      return values;
    }

    const raw = values ?? form.getValues();

    return formValuesToProto({
      desc: schema,
      values: normalizeFormValues(schema, raw),
      source: sourceMessageRef.current,
      options: conversionOptions,
    });
  };

  const createUpdateMask = () =>
    createDirtyUpdateMask({
      schema,
      dirtyFields:
        validationScope === "modified-fields"
          ? modifiedFieldsRef.current
          : dirtyFields,
      currentValues: form.getValues(),
      initialValues,
    });

  const [serverErrorContext, setServerErrorContext] = useState<
    ConnectErrorContext | undefined
  >(undefined);

  const clearServerErrorContext = () => {
    setServerErrorContext(undefined);
  };

  const setServerErrors = (error: unknown) => {
    const context = extractConnectErrorContext(error);

    setServerErrorContext(context);

    if (!(error instanceof ConnectError)) {
      return {
        context,
        handled: false,
        unmapped: [] as {
          field: string;
          description: string;
        }[],
      };
    }

    const { fieldMessages, unmapped } = collectServerFieldErrors(
      schema,
      error,
      pathPrefixes
    );

    let handled = false;

    for (const [path, messages] of fieldMessages) {
      form.setError(
        path,
        {
          message: messages[0]?.message ?? "",
          type: "server",
          types: Object.fromEntries(
            messages.map(({ message, criterion }, index) => [
              `${criterion ?? ""}${index}`,
              message,
            ])
          ),
        },
        handled ? undefined : { shouldFocus: true }
      );

      handled = true;
    }

    return { context, handled, unmapped };
  };

  return {
    ...form,
    clearServerErrorContext,
    createMessage,
    createUpdateMask,
    reset,
    resetField,
    serverErrorContext,
    setServerErrors,
    setValue,
    setValues,
  } satisfies UseProtoFormReturn<DescMessage>;
}

const useProtoFormDefaults = <Desc extends DescMessage>(
  schema: Desc,
  init?: MessageInitShape<Desc>
) => create(schema, init);

const restoreDefaultSection = (
  form: UseFormReturn<
    ProtoFormShape<DescMessage>,
    unknown,
    MessageShape<DescMessage>
  >,
  name: FieldPath<ProtoFormShape<DescMessage>>,
  options: Parameters<
    UseFormReturn<
      ProtoFormShape<DescMessage>,
      unknown,
      MessageShape<DescMessage>
    >["resetField"]
  >[1]
) => {
  if (options?.defaultValue !== undefined) {
    return;
  }

  const defaultValue: unknown = getFormValue(
    form.formState.defaultValues,
    name
  );

  if (defaultValue === undefined) {
    form.resetField(name, options);

    return;
  }

  form.setValue(name, defaultValue, {
    shouldDirty: !(options?.keepDirty === true),
  });

  if (!(options?.keepError === true)) {
    form.clearErrors(name);
  }
};

export type { ConnectErrorContext } from "../../lib/protobuf-provider/connect-error-context.js";

export {
  type ProtoValidationScope,
  type UseProtoFormOptions,
  type UseProtoFormReturn,
  useProtoForm,
  useProtoFormDefaults,
};
