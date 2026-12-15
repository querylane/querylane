import { buildContainsFilter } from "@/lib/domain/aip-filter";
import { parseResourceLeafId } from "@/lib/resources/parse";

const resourceDisplayName = (resource: {
  displayName?: string;
  name: string;
}) => (resource.displayName ?? "") || parseResourceLeafId(resource.name);

const matchesNameFilter = (name: string, query: string) => {
  const trimmed = query.trim();

  return !trimmed || name.toLowerCase().includes(trimmed.toLowerCase());
};

const buildNameContainsFilter = (query: string) =>
  buildContainsFilter("name", query);

export { buildNameContainsFilter, matchesNameFilter, resourceDisplayName };
