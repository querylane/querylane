import {
  FieldDescription as FieldDescriptionPrimitive,
  FieldLabel as FieldLabelPrimitive,
  Field as FieldPrimitive,
} from "@ui-sdk/react/field";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import { isNonEmptyString } from "@/lib/value-guards";

const fieldVariants = cva(
  "group/field flex w-full gap-3 data-[invalid=true]:text-destructive",
  {
    variants: {
      orientation: {
        vertical: "flex-col *:w-full [&>.sr-only]:w-auto",
        horizontal:
          "flex-row items-center has-[>[data-querylane-slot=field-content]]:items-start *:data-[querylane-slot=field-label]:flex-auto has-[>[data-querylane-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
        responsive:
          "flex-col *:w-full @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto @md/field-group:has-[>[data-querylane-slot=field-content]]:items-start @md/field-group:*:data-[querylane-slot=field-label]:flex-auto [&>.sr-only]:w-auto @md/field-group:has-[>[data-querylane-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      },
    },
    defaultVariants: {
      orientation: "vertical",
    },
  }
);

const Field = ({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof FieldPrimitive> &
  VariantProps<typeof fieldVariants>) => (
  <FieldPrimitive
    className={cn(fieldVariants({ orientation }), className)}
    data-orientation={orientation}
    data-querylane-slot="field"
    {...props}
  />
);

const FieldContent = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "group/field-content flex flex-1 flex-col gap-1 leading-snug",
      className
    )}
    data-querylane-slot="field-content"
    {...props}
  />
);

const FieldLabel = ({
  className,
  ...props
}: React.ComponentProps<typeof FieldLabelPrimitive>) => (
  <FieldLabelPrimitive
    className={cn(
      "group/field-label peer/field-label flex w-fit gap-2 leading-snug group-data-[disabled=true]/field:opacity-50 has-data-checked:border-primary/30 has-data-checked:bg-primary/5 has-[>[data-querylane-slot=field]]:rounded-md has-[>[data-querylane-slot=field]]:border has-[>[data-querylane-slot=field]]:not-has-[:disabled,[data-disabled]]:hover:bg-muted/50 has-[>[data-querylane-slot=field]]:has-[:focus-visible]:border-ring has-[>[data-querylane-slot=field]]:has-[:focus-visible]:ring-3 has-[>[data-querylane-slot=field]]:has-[:focus-visible]:ring-ring/50 *:data-[querylane-slot=field]:p-3 dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10",
      "has-[>[data-querylane-slot=field]]:w-full has-[>[data-querylane-slot=field]]:flex-col",
      className
    )}
    data-querylane-slot="field-label"
    {...props}
  />
);

const FieldTitle = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex w-fit items-center gap-2 text-sm font-medium group-data-[disabled=true]/field:opacity-50",
      className
    )}
    data-querylane-slot="field-label"
    {...props}
  />
);

const FieldDescription = ({
  className,
  ...props
}: React.ComponentProps<typeof FieldDescriptionPrimitive>) => (
  <FieldDescriptionPrimitive
    className={cn(
      "text-left text-sm leading-normal font-normal text-muted-foreground group-has-data-horizontal/field:text-balance [[data-variant=legend]+&]:-mt-1.5",
      "last:mt-0 nth-last-2:-mt-1",
      "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
      className
    )}
    data-querylane-slot="field-description"
    {...props}
  />
);

type FieldErrors = ({ message?: string } | undefined)[];

const describeFieldErrors = (errors: FieldErrors | undefined) => {
  if (errors === undefined || errors.length === 0) {
    return null;
  }

  const uniqueErrors = [
    ...new Map(errors.map((error) => [error?.message, error])).values(),
  ];

  if (uniqueErrors.length === 1) {
    return uniqueErrors[0]?.message;
  }

  return (
    <ul className="ml-4 flex list-disc flex-col gap-1">
      {uniqueErrors.map((error) => {
        const message = error?.message;

        return isNonEmptyString(message) ? (
          <li key={message}>{message}</li>
        ) : null;
      })}
    </ul>
  );
};

const FieldError = ({
  className,
  children,
  errors,
  ...props
}: React.ComponentProps<"div"> & { errors?: FieldErrors }) => {
  const hasChildren = Boolean(children);
  const content = hasChildren ? children : describeFieldErrors(errors);
  const hasContent = Boolean(content);

  if (!hasContent) {
    return null;
  }

  return (
    <div
      className={cn("text-sm font-normal text-destructive", className)}
      data-querylane-slot="field-error"
      role="alert"
      {...props}
    >
      {content}
    </div>
  );
};

export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
};
