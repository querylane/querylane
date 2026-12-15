import type { ReactNode } from "react";
import { Fragment } from "react";

const ListCells = ({
  order,
  cells,
}: {
  order: readonly string[];
  cells: Record<string, ReactNode>;
}) => order.map((id) => <Fragment key={id}>{cells[id]}</Fragment>);

export { ListCells };
