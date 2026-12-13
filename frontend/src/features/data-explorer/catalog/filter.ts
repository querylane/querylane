import { buildContainsFilter } from "@/lib/domain/aip-filter";
import { parseResourceLeafId } from "@/lib/resources/parse";

function resourceDisplayName(resource: { displayName?: string; name: string }) {
  return (resource.displayName ?? "") || parseResourceLeafId(resource.name);
}

function matchesNameFilter(name: string, query: string) {
  const trimmed = query.trim();

  return !trimmed || name.toLowerCase().includes(trimmed.toLowerCase());
}

function buildNameContainsFilter(query: string) {
  return buildContainsFilter("name", query);
}

export { buildNameContainsFilter, matchesNameFilter, resourceDisplayName };
