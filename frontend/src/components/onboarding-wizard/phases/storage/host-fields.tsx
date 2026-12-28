import { useId } from "react";
import { useController } from "react-hook-form";
import { LabeledInput } from "@/components/onboarding-wizard/shared/labeled-input";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import type { PostgresConfigSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

export const MetadataHostFields = ({
  form,
}: {
  form: UseProtoFormReturn<typeof PostgresConfigSchema>;
}) => {
  const hostId = useId();
  const portId = useId();

  const { control } = form;
  const host = useController({ control, name: "host" });
  const port = useController({ control, name: "port" });

  const { onBlur: blurHost, onChange: changeHost, ref: hostRef } = host.field;
  const { onBlur: blurPort, ref: portRef } = port.field;

  const changePort = (value: string) => {
    port.field.onChange(value === "" ? Number.NaN : Number(value));
  };

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px]">
      <LabeledInput
        error={host.fieldState.error?.message}
        id={hostId}
        label="Host"
        name={host.field.name}
        onBlur={blurHost}
        onValueChange={changeHost}
        ref={hostRef}
        value={host.field.value ?? ""}
      />
      <LabeledInput
        error={port.fieldState.error?.message}
        id={portId}
        label="Port"
        name={port.field.name}
        onBlur={blurPort}
        onValueChange={changePort}
        ref={portRef}
        value={
          Number.isFinite(port.field.value) ? String(port.field.value) : ""
        }
      />
    </div>
  );
};
