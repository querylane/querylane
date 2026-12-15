"use client";

import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { grantorSummary } from "@/components/console-pages/role/grants/model/grantors";
import { RELATION_TYPES } from "@/components/console-pages/role/grants/model/object-meta";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import {
  dedupePrivileges,
  objectDisplayName,
} from "@/components/console-pages/role/grants/model/role-grants-shared";
import { HeldPillStrip } from "@/components/console-pages/role/grants/role-grants-pills";
import { Button } from "@/components/ui/querylane/buttons/button";

const GrantRowName = ({ object }: { object: GrantedObject }) => {
  if (RELATION_TYPES.has(object.objectType) && object.schemaName) {
    return (
      <span className="truncate font-mono text-(length:--text-label-lg)">
        <span className="text-muted-foreground">{object.schemaName}.</span>
        {object.objectName}
      </span>
    );
  }

  return (
    <span className="truncate font-mono text-(length:--text-label-lg)">
      {objectDisplayName(object)}
    </span>
  );
};

const ObjectRow = ({
  columns,
  object,
}: {
  columns: string[];
  object: GrantedObject;
}) => {
  const [open, setOpen] = useState(false);
  const privileges = dedupePrivileges(object.privileges);
  const heldCount = privileges.length;
  const grantCount = privileges.filter((p) => p.grantable).length;
  const grantor = grantorSummary(object.grantors);

  const handleToggleGrant = () => {
    setOpen(!open);
  };

  return (
    <div className={cn("rounded-sm", open && "bg-foreground/2")}>
      <Button
        aria-expanded={open}
        className="h-auto w-full items-center justify-start"
        onClick={handleToggleGrant}
        presentation="grant-group"
        type="button"
        variant="ghost"
      >
        <ChevronRight
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-90"
          )}
        />
        <GrantRowName object={object} />
        <span className="ml-auto shrink-0 font-mono text-xs whitespace-nowrap text-muted-foreground">
          {heldCount} priv{heldCount === 1 ? "" : "s"}
          {grantCount > 0 ? (
            <span className="text-warning-600/90 dark:text-warning-400/90">
              {" "}
              · {grantCount}+
            </span>
          ) : null}
        </span>
      </Button>
      {open ? (
        <div className="mt-1 flex flex-col gap-1.5 border-t border-dashed border-border/60 py-2 pr-1.5 pl-6.5">
          <div className="grid grid-cols-[90px_1fr] items-center gap-3 text-xs">
            <span className="text-xs text-muted-foreground">privileges</span>
            <HeldPillStrip columns={columns} object={object} />
          </div>
          {grantor ? (
            <div className="grid grid-cols-[90px_1fr] items-center gap-3 text-xs">
              <span className="text-xs text-muted-foreground">granted by</span>
              <span
                className="font-mono text-(length:--text-xs) text-foreground/85"
                title={grantor.title}
              >
                {grantor.text}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export { ObjectRow };
