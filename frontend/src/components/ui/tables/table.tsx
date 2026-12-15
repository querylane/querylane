import { cn } from "cn";
import type * as React from "react";

const Table = ({ className, ...props }: React.ComponentProps<"table">) => (
  <div
    className="relative w-full overflow-x-auto"
    data-querylane-slot="table-container"
  >
    <table
      className={cn("w-full caption-bottom text-sm", className)}
      data-querylane-slot="table"
      {...props}
    />
  </div>
);

const TableHeader = ({
  className,
  ...props
}: React.ComponentProps<"thead">) => (
  <thead
    className={cn("[&_tr]:border-b", className)}
    data-querylane-slot="table-header"
    {...props}
  />
);

const TableBody = ({ className, ...props }: React.ComponentProps<"tbody">) => (
  <tbody
    className={cn("[&_tr:last-child]:border-0", className)}
    data-querylane-slot="table-body"
    {...props}
  />
);

const TableFooter = ({
  className,
  ...props
}: React.ComponentProps<"tfoot">) => (
  <tfoot
    className={cn(
      "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
      className
    )}
    data-querylane-slot="table-footer"
    {...props}
  />
);

const TableCaption = ({
  className,
  ...props
}: React.ComponentProps<"caption">) => (
  <caption
    className={cn("mt-4 text-sm text-muted-foreground", className)}
    data-querylane-slot="table-caption"
    {...props}
  />
);

export { Table, TableBody, TableCaption, TableFooter, TableHeader };
