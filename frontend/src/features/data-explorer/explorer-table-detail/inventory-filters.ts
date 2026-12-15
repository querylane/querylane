import { normalizeIndexMethod } from "@/features/data-explorer/postgres/index-method-display";
import type {
  PolicyMode,
  TableIndex,
  TablePolicy,
  TableTrigger,
} from "@/protogen/querylane/console/v1alpha1/table_pb";

type TriggerStateFilter = "disabled" | "enabled";

const filterIndexesByMethod = (indexes: TableIndex[], methods: string[]) => {
  if (methods.length === 0) {
    return indexes;
  }

  const methodSet = new Set(methods);

  return indexes.filter((index) =>
    methodSet.has(normalizeIndexMethod(index.method))
  );
};

const filterPoliciesByMode = (policies: TablePolicy[], modes: PolicyMode[]) => {
  if (modes.length === 0) {
    return policies;
  }

  const modeSet = new Set(modes);

  return policies.filter((policy) => modeSet.has(policy.mode));
};

const filterTableTriggers = (
  triggers: TableTrigger[],
  filters: { search: string; states: TriggerStateFilter[] }
) => {
  const search = filters.search.trim().toLowerCase();
  const stateSet = new Set(filters.states);

  return triggers.filter((trigger) => {
    if (search && !trigger.triggerName.toLowerCase().includes(search)) {
      return false;
    }

    if (filters.states.length === 0) {
      return true;
    }

    const state = trigger.enabled ? "enabled" : "disabled";

    return stateSet.has(state);
  });
};

export type { TriggerStateFilter };

export { filterIndexesByMethod, filterPoliciesByMode, filterTableTriggers };
