import { useTransport } from "@connectrpc/connect-query";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useWatch } from "react-hook-form";
import {
  createCreateInstanceDefaultValues,
  labelsToMap,
  readCreateInstanceFormState,
} from "@/features/new-instance/defaults";
import { extractCreateInstanceFieldViolations } from "@/features/new-instance/field-violations";
import { labelRowErrors } from "@/features/new-instance/label-errors";
import {
  clearCreateInstanceProtoError,
  getCreateInstanceProtoErrors,
  setCreateInstanceProtoField,
  validateCreateInstanceProtoForm,
} from "@/features/new-instance/protoform";
import {
  canCreateInstance,
  getConnectionFingerprint,
} from "@/features/new-instance/requests";
import {
  createInstanceAndNavigate,
  testInstanceConnection,
} from "@/features/new-instance/submission";
import type {
  CreateInstanceLabel,
  InlineNotice,
} from "@/features/new-instance/workflow";
import { createCreateInstanceWorkflowState } from "@/features/new-instance/workflow";
import {
  useCreateInstanceMutation,
  useTestInstanceConnectionMutation,
} from "@/hooks/api/instance/mutations";
import { useProtoForm } from "@/hooks/use-proto-form/use-proto-form";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { runPendingAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import { CreateInstanceSpecSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { focusFirstCreateInstanceInvalidField } from "@/routes/new-instance-focus";
import type {
  CreateInstanceFieldName,
  CreateInstanceFormErrors,
  CreateInstanceInvalidFieldName,
} from "@/routes/new-instance-validation";

const CONNECTION_FIELDS = new Set<CreateInstanceFieldName>([
  "database",
  "host",
  "password",
  "port",
  "sslMode",
  "sslNegotiation",
  "username",
]);

const withoutFieldError = (
  errors: CreateInstanceFormErrors,
  field: CreateInstanceInvalidFieldName
) => {
  const { [field]: _removed, ...remaining } = errors;

  if (field === "labels") {
    const { labelRows: _rows, ...withoutLabels } = remaining;

    return withoutLabels;
  }

  return remaining;
};

const getSupplementalServerErrors = (fieldErrors: CreateInstanceFormErrors) => {
  const errors: CreateInstanceFormErrors = {};

  if (isNonEmptyString(fieldErrors.instanceId)) {
    errors.instanceId = fieldErrors.instanceId;
  }

  if (isNonEmptyString(fieldErrors.labels)) {
    errors.labels = fieldErrors.labels;
  }

  return errors;
};

const hasSupplementalServerError = (errors: CreateInstanceFormErrors) =>
  Boolean((errors.instanceId ?? "") || errors.labels);

const createServerNotice = ({
  action,
  error,
  generalErrors,
  handled,
}: {
  action: "create instance" | "test instance connection";
  error: unknown;
  generalErrors: string[];
  handled: boolean;
}) => {
  if (generalErrors.length > 0) {
    return {
      message: generalErrors.join(" "),
      variant: "error",
    } satisfies InlineNotice | null;
  }

  if (handled) {
    return null;
  }

  const uiError = normalizeAppUiError(error, {
    action,
    area: "create-instance",
    source: "mutation",
    surface: "inline",
  });

  return {
    message: uiError.message,
    variant: "error",
  } satisfies InlineNotice | null;
};

export const useCreateInstancePageController = () => {
  const navigate = useNavigate({ from: "/new-instance" });
  const queryClient = useQueryClient();
  const transport = useTransport();
  const createInstanceMutation = useCreateInstanceMutation();
  const testInstanceConnectionMutation = useTestInstanceConnectionMutation();
  const initialWorkflow = createCreateInstanceWorkflowState();

  const formDefaults = createCreateInstanceDefaultValues(
    initialWorkflow.formState
  );

  const form = useProtoForm(CreateInstanceSpecSchema, {
    defaultValues: formDefaults,
    mode: "onChange",
    serverPathPrefixes: ["spec", "instance"],
  });

  useWatch({ control: form.control });

  const [instanceId, setInstanceId] = useState(
    initialWorkflow.formState.instanceId
  );

  const [labels, setLabels] = useState(initialWorkflow.formState.labels);

  const [showAdvanced, setShowAdvanced] = useState(
    initialWorkflow.showAdvanced
  );

  const [testResult, setTestResult] = useState(initialWorkflow.testResult);
  const [formNotice, setFormNotice] = useState(initialWorkflow.formNotice);

  const [supplementalErrors, setSupplementalErrors] =
    useState<CreateInstanceFormErrors>(initialWorkflow.formErrors);

  const [firstInvalidField, setFirstInvalidField] =
    useState<CreateInstanceInvalidFieldName | null>(
      initialWorkflow.firstInvalidField
    );

  const [isTesting, setIsTesting] = useState(initialWorkflow.isTesting);

  const [
    lastSuccessfulConnectionFingerprint,
    setLastSuccessfulConnectionFingerprint,
  ] = useState(initialWorkflow.lastSuccessfulConnectionFingerprint);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [invalidFieldFocusRequest, setInvalidFieldFocusRequest] = useState(0);

  const requestInvalidFieldFocus = () => {
    setInvalidFieldFocusRequest((request) => request + 1);
  };

  const focusFirstInvalidFieldAfterCommit =
    function focusFirstInvalidFieldAfterCommit() {
      if (invalidFieldFocusRequest > 0) {
        focusFirstCreateInstanceInvalidField();
      }
    };

  useEffect(focusFirstInvalidFieldAfterCommit, [invalidFieldFocusRequest]);

  const actionPendingRef = useRef<boolean>(false);
  const connectionRevisionRef = useRef(0);

  const formState = readCreateInstanceFormState({
    form,
    instanceId,
    labels,
  });

  const formErrors = getCreateInstanceProtoErrors(form, supplementalErrors);

  formErrors.labelRows =
    supplementalErrors.labelRows ??
    labelRowErrors(form.formState.errors.labels, labels);

  const workflowState = {
    ...initialWorkflow,
    formErrors,
    formState,
    lastSuccessfulConnectionFingerprint,
  };

  const canCreate = canCreateInstance(workflowState);

  const resetConnectionVerification = () => {
    connectionRevisionRef.current += 1;

    setLastSuccessfulConnectionFingerprint(null);

    setTestResult(null);
  };

  const updateField = (field: CreateInstanceFieldName, value: string) => {
    setSupplementalErrors((current) => withoutFieldError(current, field));

    clearCreateInstanceProtoError(form, field);

    setFirstInvalidField((current) => (current === field ? null : current));

    setFormNotice(null);

    if (field === "instanceId") {
      setInstanceId(value);
    } else {
      setCreateInstanceProtoField(form, field, value);
    }

    if (CONNECTION_FIELDS.has(field)) {
      resetConnectionVerification();
    }
  };

  const updateLabels = (nextLabels: CreateInstanceLabel[]) => {
    setLabels(nextLabels);

    form.clearErrors("labels");

    form.setValue("labels", labelsToMap(nextLabels), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: false,
    });

    setSupplementalErrors((current) => withoutFieldError(current, "labels"));

    setFirstInvalidField((current) => (current === "labels" ? null : current));
  };

  const validate = async () => {
    const validation = await validateCreateInstanceProtoForm(form, formState);

    setSupplementalErrors(validation.errors);

    setFirstInvalidField(validation.firstInvalidField);

    if (validation.firstInvalidField) {
      if (
        validation.firstInvalidField === "instanceId" ||
        validation.firstInvalidField === "labels"
      ) {
        setShowAdvanced(true);
      }

      requestInvalidFieldFocus();

      return false;
    }

    return true;
  };

  const applyServerError = (
    error: unknown,
    action: "create instance" | "test instance connection"
  ) => {
    const protoOutcome = form.setServerErrors(error);
    const legacyOutcome = extractCreateInstanceFieldViolations(error);
    const extraErrors = getSupplementalServerErrors(legacyOutcome.fieldErrors);
    const hasExtraErrors = hasSupplementalServerError(extraErrors);

    setSupplementalErrors(extraErrors);

    setFirstInvalidField(legacyOutcome.firstInvalidField);

    if (hasExtraErrors) {
      setShowAdvanced(true);
    }

    if (legacyOutcome.firstInvalidField) {
      requestInvalidFieldFocus();
    }

    return createServerNotice({
      action,
      error,
      generalErrors: legacyOutcome.generalErrors,
      handled: protoOutcome.handled || hasExtraErrors,
    });
  };

  const handleBack = () => {
    handleNavigationResult(navigate({ to: "/" }), {
      area: "new-instance.back",
    });
  };

  const runValidatedAction = async (
    setPending: (pending: boolean) => void,
    action: () => Promise<void>
  ) => {
    if (actionPendingRef.current) {
      return;
    }

    const revision = connectionRevisionRef.current;

    await runPendingAction(
      (pending) => {
        actionPendingRef.current = pending;

        setPending(pending);
      },
      async () => {
        if (!(await validate()) || revision !== connectionRevisionRef.current) {
          return;
        }

        form.clearServerErrorContext();

        setFormNotice(null);

        await action();
      }
    );
  };

  const handleTestConnection = async () => {
    await runValidatedAction(setIsTesting, async () => {
      setTestResult(null);

      const revision = connectionRevisionRef.current;

      const outcome = await testInstanceConnection({
        formState,
        mutateAsync: testInstanceConnectionMutation.mutateAsync,
      });

      if (revision !== connectionRevisionRef.current) {
        return;
      }

      if (!outcome.ok) {
        setTestResult(
          applyServerError(outcome.error, "test instance connection")
        );

        setLastSuccessfulConnectionFingerprint(null);

        return;
      }

      setTestResult(outcome.notice);

      setLastSuccessfulConnectionFingerprint(
        getConnectionFingerprint(formState)
      );
    });
  };

  const handleCreate = async () => {
    if (!canCreate) {
      return;
    }

    await runValidatedAction(setIsSubmitting, async () => {
      const outcome = await createInstanceAndNavigate({
        formState,
        mutateAsync: createInstanceMutation.mutateAsync,
        navigate,
        queryClient,
        transport,
      });

      if (outcome.ok) {
        resetConnectionVerification();
      }

      setFormNotice(
        outcome.ok
          ? outcome.notice
          : applyServerError(outcome.error, "create instance")
      );
    });
  };

  return {
    canCreate,
    firstInvalidField,
    formErrors,
    formNotice,
    formState,
    handleBack,
    handleCreate,
    handleTestConnection,
    isPending: (createInstanceMutation.isPending || isSubmitting) && !isTesting,
    isTesting,
    setLabels: updateLabels,
    showAdvanced,
    testResult,
    toggleAdvanced: () => {
      setShowAdvanced((current) => !current);
    },
    updateField,
  };
};
