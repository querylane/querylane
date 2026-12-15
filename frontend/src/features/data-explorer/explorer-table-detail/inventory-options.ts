import type { FacetedFilterOption } from "@/components/ui/tables/data-table/facet-types";
import type { TriggerStateFilter } from "@/features/data-explorer/explorer-table-detail/inventory-filters";
import {
  describePostgresIndexMethod,
  normalizeIndexMethod,
} from "@/features/data-explorer/postgres/index-method-display";
import { formatPolicyMode } from "@/lib/protobuf-enums";
import type {
  TableConstraint,
  TableIndex,
  TablePolicy,
  TableTrigger,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { CONSTRAINT_TYPE_LABELS } from "./labels";

const TRIGGER_STATE_FILTER_LABELS: Record<TriggerStateFilter, string> = {
  disabled: "Disabled",
  enabled: "Enabled",
};

const uniqueSortedOptions = <Value extends string>(values: Value[]) =>
  [...new Set(values.filter(Boolean))]
    .toSorted((left, right) => left.localeCompare(right))
    .map((value) => ({ label: value, value }));

const presentConstraintKindOptions = (constraints: TableConstraint[]) =>
  [...new Set(constraints.map((constraint) => constraint.type))]
    .toSorted((left, right) =>
      CONSTRAINT_TYPE_LABELS[left].localeCompare(CONSTRAINT_TYPE_LABELS[right])
    )
    .map((type) => ({
      label: CONSTRAINT_TYPE_LABELS[type],
      value: String(type),
    }));

const presentIndexMethodOptions = (indexes: TableIndex[]) => {
  const options = new Map<string, string>();

  for (const index of indexes) {
    const value = normalizeIndexMethod(index.method);

    options.set(value, describePostgresIndexMethod(index.method).label);
  }

  return [...options.entries()]
    .toSorted((left, right) => left[1].localeCompare(right[1]))
    .map(([value, label]) => ({ label, value }));
};

const presentPolicyModeOptions = (policies: TablePolicy[]) =>
  [...new Set(policies.map((policy) => policy.mode))]
    .toSorted((left, right) =>
      formatPolicyMode(left).localeCompare(formatPolicyMode(right))
    )
    .map((mode) => ({ label: formatPolicyMode(mode), value: String(mode) }));

const presentTriggerStateOptions = (triggers: TableTrigger[]) => {
  const present = new Set<TriggerStateFilter>(
    triggers.map((trigger) => (trigger.enabled ? "enabled" : "disabled"))
  );

  const options: FacetedFilterOption[] = [];

  for (const value of ["enabled", "disabled"] satisfies TriggerStateFilter[]) {
    if (present.has(value)) {
      options.push({ label: TRIGGER_STATE_FILTER_LABELS[value], value });
    }
  }

  return options;
};

const isTriggerStateFilter = (value: string): value is TriggerStateFilter =>
  value === "disabled" || value === "enabled";

export {
  isTriggerStateFilter,
  presentConstraintKindOptions,
  presentIndexMethodOptions,
  presentPolicyModeOptions,
  presentTriggerStateOptions,
  uniqueSortedOptions,
};
