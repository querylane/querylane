import type { TableForeignKeyReference } from "@/components/data-grid/table-data-grid/cell/reference-state";
import type { TableConstraint } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { ConstraintType } from "@/protogen/querylane/console/v1alpha1/table_pb";

const deriveForeignKeyReferences = (
  constraints: readonly TableConstraint[] | undefined
) => {
  if (!constraints) {
    return [] satisfies TableForeignKeyReference[];
  }

  return constraints.flatMap((constraint) => {
    if (
      constraint.type !== ConstraintType.FOREIGN_KEY ||
      !constraint.referencedTable ||
      constraint.columnNames.length === 0 ||
      constraint.columnNames.length !== constraint.referencedColumnNames.length
    ) {
      return [];
    }

    return [
      {
        sourceColumns: constraint.columnNames,
        targetColumns: constraint.referencedColumnNames,
        targetTableName: constraint.referencedTable,
      },
    ];
  });
};

export { deriveForeignKeyReferences };
