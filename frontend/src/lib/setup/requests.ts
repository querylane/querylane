import { create as createProto } from "@bufbuild/protobuf";
import { attachAppUiErrorContext } from "@/lib/errors/normalize";
import type { PostgresConfig } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { PostgresConfigSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import type {
  SetupAppDatabaseResponse,
  SetupProgressEvent,
  WatchConfigChangesResponse,
} from "@/protogen/querylane/console/v1alpha1/onboarding_pb";
import {
  EmbeddedSetupConfigSchema,
  SetupAppDatabaseRequestSchema,
  SetupStep,
  StepState,
} from "@/protogen/querylane/console/v1alpha1/onboarding_pb";

type StepProgressCallback = (event: SetupProgressEvent) => void;

interface SetupStreamFailure {
  failedEvent: SetupProgressEvent;
  message: string;
}

const buildPostgresConfig = (config: PostgresConfig) =>
  createProto(PostgresConfigSchema, {
    database: config.database,
    host: config.host,
    password: config.password,
    port: config.port,
    sslMode: config.sslMode,
    sslNegotiation: config.sslNegotiation,
    username: config.username,
  });

const buildSetupAppDatabaseRequest = (config: PostgresConfig) =>
  createProto(SetupAppDatabaseRequestSchema, {
    setup: {
      case: "postgresConfig",
      value: buildPostgresConfig(config),
    },
  });

const buildEmbeddedSetupRequest = (config?: {
  mode?: "ephemeral" | "persistent" | undefined;
}) =>
  createProto(SetupAppDatabaseRequestSchema, {
    setup: {
      case: "embeddedConfig",
      value: createProto(EmbeddedSetupConfigSchema, {
        mode: config?.mode ?? "persistent",
      }),
    },
  });

const getProgressFailureMessage = (event: SetupProgressEvent | undefined) => {
  if (!event || event.state !== StepState.FAILED) {
    return null;
  }

  return {
    failedEvent: event,
    message: event.error || event.displayName || "Database setup failed",
  } satisfies SetupStreamFailure | null;
};

const createSetupStreamFailureError = (failure: SetupStreamFailure) => {
  const error = new Error(failure.message);

  attachAppUiErrorContext(error, {
    area: "setup-stream",
    source: "setup_stream",
    stepDisplayName: failure.failedEvent.displayName || undefined,
    stepId: failure.failedEvent.stepId || undefined,
  });

  return Object.assign(error, {
    failedEvent: failure.failedEvent,
  });
};

const isSetupCompletionEvent = (event: SetupProgressEvent) =>
  event.stepId === SetupStep.PERSISTING_CONFIG &&
  event.state === StepState.SUCCEEDED;

const consumeSetupStreamWithProgress = async (
  stream: AsyncIterable<SetupAppDatabaseResponse>,
  onProgress: StepProgressCallback
) => {
  let failureMessage: SetupStreamFailure | null = null;
  let setupCompleted = false;

  for await (const response of stream) {
    const { event } = response;

    if (event) {
      onProgress(event);

      if (isSetupCompletionEvent(event)) {
        setupCompleted = true;
      }
    }

    const message = getProgressFailureMessage(event);

    if (message) {
      failureMessage = message;
    }
  }

  if (failureMessage) {
    return failureMessage;
  }

  if (!setupCompleted) {
    throw new Error("Database setup stream ended before setup completed");
  }

  return null;
};

const isWatchCompletionEvent = (event: SetupProgressEvent) =>
  event.stepId === SetupStep.INITIALIZING_SERVICES &&
  event.state === StepState.SUCCEEDED;

const consumeWatchStreamWithProgress = async (
  stream: AsyncIterable<WatchConfigChangesResponse>,
  onProgress: StepProgressCallback
) => {
  let failureMessage: SetupStreamFailure | null = null;

  for await (const response of stream) {
    const { event } = response;

    if (event) {
      onProgress(event);

      if (isWatchCompletionEvent(event)) {
        failureMessage = null;
      }
    }

    const message = getProgressFailureMessage(event);

    if (message) {
      failureMessage = message;
    }
  }

  return failureMessage;
};

export type { StepProgressCallback };

export {
  buildEmbeddedSetupRequest,
  buildSetupAppDatabaseRequest,
  consumeSetupStreamWithProgress,
  consumeWatchStreamWithProgress,
  createSetupStreamFailureError,
};
