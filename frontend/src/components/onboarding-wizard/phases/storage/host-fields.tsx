import { useId } from "react";
import { Controller } from "react-hook-form";
import { LabeledInput } from "@/components/onboarding-wizard/shared/labeled-input";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import type { PostgresConfigSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

export function MetadataHostFields({
  form,
}: {
  form: UseProtoFormReturn<typeof PostgresConfigSchema>;
}) {
  const hostId = useId();
  const portId = useId();

  const {
    control,
    formState: { errors },
  } = form;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px]">
      <Controller
        control={control}
        name="host"
        render={({ field }) => (
          <LabeledInput
            error={errors.host?.message}
            id={hostId}
            label="Host"
            name={field.name}
            onBlur={() => {
              field.onBlur();
            }}
            onValueChange={(value) => {
              field.onChange(value);
            }}
            ref={field.ref}
            value={field.value ?? ""}
          />
        )}
      />
      <Controller
        control={control}
        name="port"
        render={({ field }) => (
          <LabeledInput
            error={errors.port?.message}
            id={portId}
            label="Port"
            name={field.name}
            onBlur={() => {
              field.onBlur();
            }}
            onValueChange={(value) => {
              field.onChange(value === "" ? Number.NaN : Number(value));
            }}
            ref={field.ref}
            value={Number.isFinite(field.value) ? String(field.value) : ""}
          />
        )}
      />
    </div>
  );
}
