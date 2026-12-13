import type { SslModeOptionValue } from "@/lib/postgres/ssl/modes";
import type { SslNegotiationOptionValue } from "@/lib/postgres/ssl/negotiation";
import type {
  CreateInstanceFormErrors,
  CreateInstanceInvalidFieldName,
} from "@/routes/new-instance-validation";

const DEFAULT_POSTGRES_PORT = "5432";

interface InlineNotice {
  message: string;
  variant: "error" | "success";
}

interface CreateInstanceLabel {
  id: string;
  key: string;
  value: string;
}

interface CreateInstanceFormState {
  database: string;
  displayName: string;
  host: string;
  instanceId: string;
  labels: CreateInstanceLabel[];
  password: string;
  port: string;
  sslMode: SslModeOptionValue;
  sslNegotiation: SslNegotiationOptionValue;
  username: string;
}

interface CreateInstanceWorkflowState {
  firstInvalidField: CreateInstanceInvalidFieldName | null;
  formErrors: CreateInstanceFormErrors;
  formNotice: InlineNotice | null;
  formState: CreateInstanceFormState;
  isTesting: boolean;
  lastSuccessfulConnectionFingerprint: string | null;
  showAdvanced: boolean;
  testResult: InlineNotice | null;
}

function createEmptyFormState() {
  return {
    database: "postgres",
    displayName: "",
    host: "",
    instanceId: "",
    labels: [],
    password: "",
    port: DEFAULT_POSTGRES_PORT,
    sslMode: "prefer",
    sslNegotiation: "postgres",
    username: "postgres",
  } satisfies CreateInstanceFormState;
}

type CreateInstanceWorkflowInitialState = Partial<
  Omit<CreateInstanceWorkflowState, "formState">
> & { formState?: Partial<CreateInstanceFormState> };

function createCreateInstanceWorkflowState(
  initialState?: CreateInstanceWorkflowInitialState
) {
  const emptyState = {
    firstInvalidField: null,
    formErrors: {},
    formNotice: null,
    formState: createEmptyFormState(),
    isTesting: false,
    lastSuccessfulConnectionFingerprint: null,
    showAdvanced: false,
    testResult: null,
  } satisfies CreateInstanceWorkflowState;

  return initialState
    ? {
        ...emptyState,
        ...initialState,
        formState: { ...emptyState.formState, ...initialState.formState },
      }
    : emptyState;
}

function createInstanceLabel() {
  return {
    id: crypto.randomUUID(),
    key: "",
    value: "",
  } satisfies CreateInstanceLabel;
}

export type {
  CreateInstanceFormState,
  CreateInstanceLabel,
  CreateInstanceWorkflowState,
  InlineNotice,
};

export { createCreateInstanceWorkflowState, createInstanceLabel };
