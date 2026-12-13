import { useController } from "react-hook-form";
import { LabeledInput } from "@/components/onboarding-wizard/shared/labeled-input";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import type { PostgresConfigSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

type StorageControl = UseProtoFormReturn<
  typeof PostgresConfigSchema
>["control"];

function CredentialField({
  control,
  label,
  name,
  autoComplete,
}: {
  control: StorageControl;
  label: string;
  name: "database" | "username" | "password";
  autoComplete?: "current-password" | "username";
}) {
  const { field, fieldState } = useController({ control, name });

  return (
    <LabeledInput
      autoComplete={autoComplete}
      error={fieldState.error?.message}
      label={label}
      name={field.name}
      onBlur={() => {
        field.onBlur();
      }}
      onValueChange={(value) => {
        field.onChange(value);
      }}
      ref={field.ref}
      type={name === "password" ? "password" : "text"}
      value={field.value ?? ""}
    />
  );
}

function CredentialFields({ control }: { control: StorageControl }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <CredentialField control={control} label="Database" name="database" />
        <CredentialField
          autoComplete="username"
          control={control}
          label="Username"
          name="username"
        />
      </div>
      <CredentialField
        autoComplete="current-password"
        control={control}
        label="Password"
        name="password"
      />
    </>
  );
}

export { CredentialFields };
