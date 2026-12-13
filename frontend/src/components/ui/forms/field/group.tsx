import { cn } from "cn";
import { Separator } from "@/components/ui/layout/separator";

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      className={cn(
        "flex flex-col gap-6 has-[>[data-querylane-slot=checkbox-group]]:gap-3 has-[>[data-querylane-slot=radio-group]]:gap-3",
        className
      )}
      data-querylane-slot="field-set"
      {...props}
    />
  );
}

function FieldLegend({
  className,
  variant = "legend",
  ...props
}: React.ComponentProps<"legend"> & { variant?: "legend" | "label" }) {
  return (
    <legend
      className={cn(
        "mb-3 font-medium data-[variant=label]:text-sm data-[variant=legend]:text-base",
        className
      )}
      data-querylane-slot="field-legend"
      data-variant={variant}
      {...props}
    />
  );
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "group/field-group @container/field-group flex w-full flex-col gap-7 data-[querylane-slot=checkbox-group]:gap-3 *:data-[querylane-slot=field-group]:gap-4",
        className
      )}
      data-querylane-slot="field-group"
      {...props}
    />
  );
}

function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2",
        className
      )}
      data-content={Boolean(children)}
      data-querylane-slot="field-separator"
      {...props}
    >
      <Separator className="absolute inset-0 top-1/2" />
      {Boolean(children) && (
        <span
          className="relative mx-auto block w-fit bg-background px-2 text-muted-foreground"
          data-querylane-slot="field-separator-content"
        >
          {children}
        </span>
      )}
    </div>
  );
}

export { FieldGroup, FieldLegend, FieldSeparator, FieldSet };
