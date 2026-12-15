"use client";

import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useState } from "react";
import { grantorSummary } from "@/components/console-pages/role/grants/model/grantors";
import {
  AUTO_EXPAND_THRESHOLD,
  GRANT_GROUPS,
} from "@/components/console-pages/role/grants/model/group-options";
import {
  FLAT_TYPES,
  GRANT_OBJECT_META,
} from "@/components/console-pages/role/grants/model/object-meta";
import {
  columnsFor,
  densityCounts,
} from "@/components/console-pages/role/grants/model/privilege-density";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { objectDisplayName } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { groupBySchema } from "@/components/console-pages/role/grants/model/schema-index";
import {
  DensityStrip,
  HeldPillStrip,
} from "@/components/console-pages/role/grants/role-grants-pills";
import { SchemaSection } from "@/components/console-pages/role/grants/schema-group";
import { Button } from "@/components/ui/querylane/buttons/button";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const GroupHeader = ({
  count,
  density,
  icon: Icon,
  onToggle,
  open,
  title,
}: {
  count: number;
  density: ReactNode;
  icon: ComponentType<{ className?: string }>;
  onToggle: () => void;
  open: boolean;
  title: string;
}) => (
  <Button
    aria-expanded={open}
    className="h-auto w-full items-center justify-start"
    onClick={onToggle}
    presentation="grant-object"
    type="button"
    variant="ghost"
  >
    <ChevronRight
      className={cn(
        "size-3.5 shrink-0 text-muted-foreground transition-transform",
        open && "rotate-90"
      )}
    />
    <span className="flex size-[22px] shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
      <Icon className="size-3.5" />
    </span>
    <span className="text-sm font-medium">{title}</span>
    <span className="font-mono text-xs tracking-control text-muted-foreground">
      {count.toLocaleString()}
    </span>
    <span className="ml-auto flex items-center">{density}</span>
  </Button>
);

const SchemaGroupedGroup = ({
  objects,
  title,
  type,
}: {
  objects: GrantedObject[];
  title: string;
  type: GrantObjectType;
}) => {
  const [open, setOpen] = useState(true);

  const meta =
    GRANT_OBJECT_META[type] ?? GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED];

  const columns = columnsFor(type, objects);
  const counts = densityCounts(objects, columns);
  const bySchema = groupBySchema(objects);

  const handleToggleGroup = () => {
    setOpen(!open);
  };

  return (
    <div className="border-t border-border">
      <GroupHeader
        count={objects.length}
        density={
          <DensityStrip
            columns={columns}
            counts={counts}
            total={objects.length}
          />
        }
        icon={meta.icon}
        onToggle={handleToggleGroup}
        open={open}
        title={title}
      />
      {open ? (
        <div className="flex flex-col pb-1.5">
          {bySchema.map(([schema, schemaObjects]) => (
            <SchemaSection
              columns={columns}
              defaultOpen={schemaObjects.length <= AUTO_EXPAND_THRESHOLD}
              key={schema}
              objects={schemaObjects}
              schema={schema}
              type={type}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
};

const FlatGroup = ({
  objects,
  title,
  type,
}: {
  objects: GrantedObject[];
  title: string;
  type: GrantObjectType;
}) => {
  const [open, setOpen] = useState(true);

  const meta =
    GRANT_OBJECT_META[type] ?? GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED];

  const columns = columnsFor(type, objects);
  const counts = densityCounts(objects, columns);

  const handleToggleGroup = () => {
    setOpen(!open);
  };

  return (
    <div className="border-t border-border">
      <GroupHeader
        count={objects.length}
        density={
          <DensityStrip
            columns={columns}
            counts={counts}
            total={objects.length}
          />
        }
        icon={meta.icon}
        onToggle={handleToggleGroup}
        open={open}
        title={title}
      />
      {open ? (
        <div className="flex flex-col pb-1.5 pl-9">
          {objects.map((object) => {
            const grantor = grantorSummary(object.grantors);

            return (
              <div
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-sm p-1.5 hover:bg-foreground/3"
                key={object.key}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-mono leading-tight text-(length:--text-label-lg)">
                    {objectDisplayName(object)}
                  </span>
                  {grantor ? (
                    <span
                      className="truncate text-xs leading-tight text-muted-foreground"
                      title={grantor.title}
                    >
                      granted by{" "}
                      <span className="font-mono text-xs text-foreground/75">
                        {grantor.text}
                      </span>
                    </span>
                  ) : null}
                </span>
                <HeldPillStrip columns={columns} object={object} />
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

const GrantGroups = ({ objects }: { objects: GrantedObject[] }) => {
  const byType = new Map<GrantObjectType, GrantedObject[]>();

  for (const object of objects) {
    const list = byType.get(object.objectType);

    if (list) {
      list.push(object);
    } else {
      byType.set(object.objectType, [object]);
    }
  }

  const groups: ((typeof GRANT_GROUPS)[number] & {
    objects: GrantedObject[];
  })[] = [];

  for (const group of GRANT_GROUPS) {
    const groupObjects = byType.get(group.type) ?? [];

    if (groupObjects.length > 0) {
      groups.push({ ...group, objects: groupObjects });
    }
  }

  return (
    <div className="border-b border-border">
      {groups.map((group) =>
        FLAT_TYPES.has(group.type) ? (
          <FlatGroup
            key={group.type}
            objects={group.objects}
            title={group.title}
            type={group.type}
          />
        ) : (
          <SchemaGroupedGroup
            key={group.type}
            objects={group.objects}
            title={group.title}
            type={group.type}
          />
        )
      )}
    </div>
  );
};

export { GrantGroups };
