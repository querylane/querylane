"use client";

import { cn } from "cn";
import { Database } from "lucide-react";
import { OBJECT_TOP } from "@/components/console-pages/role/access-map/canvas-layout";
import {
  OBJECT_NODE_WIDTH,
  OBJECT_X,
  ROLE_NODE_WIDTH,
  ROLE_X,
} from "@/components/console-pages/role/access-map/node-columns";
import type { RolesAccessMapObjectNode } from "@/components/console-pages/role/access-map/object-nodes";
import type { RolesAccessMapRoleNode } from "@/components/console-pages/role/access-map/role-nodes";
import { Button } from "@/components/ui/querylane/buttons/button";
import { assertNever } from "@/lib/assert-never";

const roleDotClass = (kind: RolesAccessMapRoleNode["kind"]) => {
  switch (kind) {
    case "super": {
      return "bg-warning-400";
    }
    case "login": {
      return "bg-positive-500";
    }
    case "repl": {
      return "bg-reference-500";
    }
    case "group":
    case "builtin": {
      return "bg-muted-foreground";
    }
    case "public": {
      return "bg-negative-500";
    }
    default: {
      return assertNever(kind);
    }
  }
};

const RoleNodeButton = ({
  dimmed,
  node,
  onSelect,
  selected,
  top,
}: {
  dimmed: boolean;
  node: RolesAccessMapRoleNode;
  onSelect: (nodeId: string) => void;
  selected: boolean;
  top: number;
}) => {
  const handleSelectRole = () => {
    onSelect(node.id);
  };

  return (
    <Button
      aria-label={`Trace access for ${node.title}`}
      aria-pressed={selected}
      className="absolute top-(--layout-top) left-(--layout-left) h-9 w-(--layout-width) justify-start text-left"
      data-dimmed={dimmed}
      data-selected={selected}
      onClick={handleSelectRole}
      presentation="access-node"
      style={{
        "--layout-left": `${ROLE_X}px`,
        "--layout-top": `${top}px`,
        "--layout-width": `${ROLE_NODE_WIDTH}px`,
      }}
      type="button"
      variant="ghost"
    >
      <span
        aria-hidden="true"
        className={cn("mr-2 size-2 rounded-full", roleDotClass(node.kind))}
      />
      <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold">
        {node.title}
      </span>
      <span className="ml-2 shrink-0 text-xs text-muted-foreground">
        {node.subtitle}
      </span>
    </Button>
  );
};

const ObjectNodeButton = ({
  dimmed,
  node,
  onSelect,
  selected,
  top,
}: {
  dimmed: boolean;
  node: RolesAccessMapObjectNode;
  onSelect: (nodeId: string) => void;
  selected: boolean;
  top: number;
}) => {
  const handleSelectObject = () => {
    onSelect(node.id);
  };

  return (
    <Button
      aria-label={`Trace access to ${node.title}`}
      aria-pressed={selected}
      className="absolute top-(--layout-top) left-(--layout-left) h-[42px] w-(--layout-width) justify-start text-left"
      data-dimmed={dimmed}
      data-selected={selected}
      onClick={handleSelectObject}
      presentation="access-node"
      style={{
        "--layout-left": `${OBJECT_X}px`,
        "--layout-top": `${top}px`,
        "--layout-width": `${OBJECT_NODE_WIDTH}px`,
      }}
      type="button"
      variant="ghost"
    >
      <Database
        aria-hidden="true"
        className="mr-2 size-3.5 shrink-0 text-muted-foreground"
      />
      <span className="min-w-0">
        <span className="block truncate font-mono text-xs leading-tight font-semibold">
          {node.title}
        </span>
        <span className="block truncate text-xs leading-tight text-muted-foreground">
          {node.subtitle}
        </span>
      </span>
    </Button>
  );
};

const EmptyObjects = ({ incomplete }: { incomplete: boolean }) => (
  <div
    className="absolute top-(--layout-top) left-(--layout-left) flex h-36 w-(--layout-width) items-center justify-center rounded-xl border border-dashed bg-background/70 text-center text-sm text-muted-foreground"
    style={{
      "--layout-left": `${OBJECT_X}px`,
      "--layout-top": `${OBJECT_TOP}px`,
      "--layout-width": `${OBJECT_NODE_WIDTH}px`,
    }}
  >
    {incomplete
      ? "Object grants may exist beyond the available results."
      : "No object grants found for the visible roles."}
  </div>
);

export { EmptyObjects, ObjectNodeButton, RoleNodeButton };
