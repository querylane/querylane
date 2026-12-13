import { ArrowLeft } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useWatch } from "react-hook-form";
import { useConnectionTest } from "@/components/onboarding-wizard/hooks/use-connection-test";
import { useOnboardingWizardControllerContext } from "@/components/onboarding-wizard/hooks/use-onboarding-wizard-controller-context";
import { ConnectionStringPasteForm } from "@/components/onboarding-wizard/phases/storage/connection-string-form";
import { UiConfiguredContinueAction } from "@/components/onboarding-wizard/phases/storage/continue-action";
import { CredentialFields } from "@/components/onboarding-wizard/phases/storage/credential-fields";
import { MetadataHostFields } from "@/components/onboarding-wizard/phases/storage/host-fields";
import { applyParsedConnectionFields } from "@/components/onboarding-wizard/phases/storage/parsed-connection";
import { toPostgresConfig } from "@/components/onboarding-wizard/phases/storage/postgres-config";
import { InternalStorageSslOptions } from "@/components/onboarding-wizard/phases/storage/ssl-options";
import {
  ConnectionTestButton,
  ConnectionTestResult,
} from "@/components/onboarding-wizard/phases/storage/test-connection";
import { SetupFlowExplainer } from "@/components/onboarding-wizard/setup-flow-explainer";
import { WizardPage } from "@/components/onboarding-wizard/shared/wizard-page";
import { Button } from "@/components/querylane-ui/buttons/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/querylane-ui/layout/tabs";
import { useProtoForm } from "@/hooks/use-proto-form/use-proto-form";
import {
  formatUnsupportedPostgresConnectionParameters,
  parsePostgresConnectionString,
} from "@/lib/postgres/connection-string";
import {
  formatSslMode,
  formatSslNegotiation,
  toSslMode,
  toSslNegotiation,
} from "@/lib/postgres/ssl/enums";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
  PostgresConfigSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { useOnboardingWizardStore } from "@/stores/onboarding-wizard-store";

interface ConnectionStringFeedback {
  error: string | null;
  warning: string | null;
}

export function UiConfiguredPhase() {
  const connectionStringId = useId();
  const connectionStringErrorId = useId();
  const sslModeId = useId();
  const sslNegotiationId = useId();
  const advancedConnectionOptionsId = useId();

  const startProgress = useOnboardingWizardStore(
    (state) => state.startProgress
  );

  const setSubmittedPostgresConfig = useOnboardingWizardStore(
    (state) => state.setSubmittedPostgresConfig
  );

  const { goBackToMethodSelection } = useOnboardingWizardControllerContext();

  const form = useProtoForm(PostgresConfigSchema, {
    defaultValues: {
      database: "querylane",
      host: "localhost",
      password: "",
      port: 5432,
      sslMode: PostgresConfig_SslMode.DISABLED,
      sslNegotiation: PostgresConfig_SslNegotiation.POSTGRES,
      username: "querylane",
    },
    mode: "all",
  });

  const { control, formState, setValue } = form;
  const { isValid } = formState;
  const watchedValues = useWatch({ control });
  const sslMode = useWatch({ control, name: "sslMode" });

  const sslModeValue = formatSslMode(
    sslMode ?? PostgresConfig_SslMode.DISABLED
  );

  const sslNegotiation = useWatch({ control, name: "sslNegotiation" });

  const sslNegotiationValue = formatSslNegotiation(
    sslNegotiation ?? PostgresConfig_SslNegotiation.POSTGRES
  );

  const [connectionStringMode, setConnectionStringMode] = useState(false);
  const [connectionStringValue, setConnectionStringValue] = useState("");

  const [connectionStringFeedback, setConnectionStringFeedback] =
    useState<ConnectionStringFeedback>({ error: null, warning: null });

  const [advancedConnectionOptionsOpen, setAdvancedConnectionOptionsOpen] =
    useState(false);

  const [testedConnectionFingerprint, setTestedConnectionFingerprint] =
    useState<string | null>(null);

  const connectionTest = useConnectionTest();

  const currentConnectionFingerprint = connectionTest.getConnectionFingerprint(
    toPostgresConfig(watchedValues)
  );

  const isCurrentConfigVerified =
    isValid &&
    connectionTest.verifiedConnectionFingerprint ===
      currentConnectionFingerprint;

  const displayedConnectionTestStatus =
    isValid && testedConnectionFingerprint === currentConnectionFingerprint
      ? connectionTest.status
      : "idle";

  const canContinue = isCurrentConfigVerified;
  const connectionStringInputRef = useRef<HTMLInputElement>(null);

  const handleConnectionStringApply = () => {
    const parsed = parsePostgresConnectionString(connectionStringValue);

    if (!parsed) {
      setConnectionStringFeedback((current) => ({
        ...current,
        error:
          "Invalid connection string. Expected format: postgres://user:password@host:port/database",
      }));

      return;
    }

    const parsedConnection = parsed;

    const warning = formatUnsupportedPostgresConnectionParameters(
      parsedConnection.unsupportedParameters
    );

    setConnectionStringFeedback({ error: null, warning });

    applyParsedConnectionFields(parsedConnection, setValue);

    setAdvancedConnectionOptionsOpen(
      parsedConnection.sslNegotiation === "direct"
    );

    setConnectionStringMode(false);

    setConnectionStringValue("");
  };

  const handleTestConnection = form.handleSubmit(
    async (values) => {
      const config = form.createMessage(values);

      setTestedConnectionFingerprint(
        connectionTest.getConnectionFingerprint(config)
      );

      await connectionTest.testConnection(config);
    },
    () => {
      setTestedConnectionFingerprint(null);

      connectionTest.resetTest();
    }
  );

  const handleContinue = () => {
    if (!canContinue) {
      return;
    }

    setSubmittedPostgresConfig(form.createMessage());

    startProgress();
  };

  return (
    <WizardPage
      description="Connect the PostgreSQL database Querylane uses for its own metadata, saved connections, and query history — not one of the servers you plan to manage."
      footer={
        <div className="flex items-center justify-between gap-4">
          <Button
            className="h-9"
            onClick={goBackToMethodSelection}
            presentation="onboarding-secondary"
            variant="ghost"
          >
            <ArrowLeft className="size-4" />
            Back
          </Button>
          <div className="flex items-center gap-3">
            <ConnectionTestButton
              onClick={handleAsyncAction(handleTestConnection)}
              status={displayedConnectionTestStatus}
            />
            <UiConfiguredContinueAction
              canContinue={canContinue}
              isValid={isValid}
              onContinue={handleContinue}
            />
          </div>
        </div>
      }
      title="Querylane internal storage"
    >
      <div className="space-y-4">
        <SetupFlowExplainer
          layout="compact"
          tone="onboarding"
          variant="configure"
        />

        <Tabs
          onValueChange={(value) => {
            const dsnMode = value === "connection_string";

            setConnectionStringMode(dsnMode);

            setConnectionStringFeedback((current) => ({
              ...current,
              error: null,
            }));

            if (dsnMode) {
              requestAnimationFrame(() => {
                connectionStringInputRef.current?.focus();
              });
            }
          }}
          value={connectionStringMode ? "connection_string" : "manual_fields"}
        >
          <TabsList>
            <TabsTrigger value="manual_fields">Manual fields</TabsTrigger>
            <TabsTrigger value="connection_string">
              Connection string
            </TabsTrigger>
          </TabsList>
          <TabsContent presentation="onboarding-form" value="manual_fields">
            <MetadataHostFields form={form} />
            <CredentialFields control={control} />
            <InternalStorageSslOptions
              contentId={advancedConnectionOptionsId}
              modeId={sslModeId}
              onOpenChange={setAdvancedConnectionOptionsOpen}
              onSslModeChange={(value) => {
                setValue("sslMode", toSslMode(value), {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              }}
              onSslNegotiationChange={(value) => {
                setValue("sslNegotiation", toSslNegotiation(value), {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              }}
              open={advancedConnectionOptionsOpen}
              sslModeValue={sslModeValue}
              sslNegotiationId={sslNegotiationId}
              sslNegotiationValue={sslNegotiationValue}
            />
          </TabsContent>
          <TabsContent presentation="onboarding" value="connection_string">
            <ConnectionStringPasteForm
              connectionStringError={connectionStringFeedback.error}
              connectionStringErrorId={connectionStringErrorId}
              connectionStringId={connectionStringId}
              connectionStringInputRef={connectionStringInputRef}
              connectionStringValue={connectionStringValue}
              onApply={handleConnectionStringApply}
              onErrorReset={() => {
                setConnectionStringFeedback((current) => ({
                  ...current,
                  error: null,
                }));
              }}
              onValueChange={(value) => {
                setConnectionStringValue(value);
              }}
            />
          </TabsContent>
        </Tabs>

        {isNonEmptyString(connectionStringFeedback.warning) ? (
          <p
            className="rounded-xl border border-warning-300/20 bg-warning-300/7 px-4 py-3 text-sm text-warning-100/90"
            role="status"
          >
            {connectionStringFeedback.warning}
          </p>
        ) : null}

        <ConnectionTestResult
          errorMessage={connectionTest.errorMessage}
          isCurrentConfigVerified={isCurrentConfigVerified}
          status={displayedConnectionTestStatus}
        />
      </div>
    </WizardPage>
  );
}
