interface ListSort {
  desc: boolean;
  id: string;
}

type ListSortValue = string | number | bigint | boolean | null | undefined;

function resolveListColumnOrder(
  order: readonly string[] | undefined,
  available: readonly string[]
) {
  const known = new Set(available);

  return [
    ...new Set([...(order ?? []).filter((id) => known.has(id)), ...available]),
  ] satisfies string[];
}

function resolveListSorting(
  sorting: readonly ListSort[],
  available: readonly string[]
) {
  const known = new Set(available);
  const seen = new Set<string>();

  return sorting.filter(({ id }) => {
    if (!known.has(id) || seen.has(id)) {
      return false;
    }

    seen.add(id);

    return true;
  });
}

function listSortDirection(id: string, sorting: readonly ListSort[]) {
  const current = sorting.find((sort) => sort.id === id);

  if (!current) {
    return undefined;
  }

  return current.desc ? "descending" : "ascending";
}

export type { ListSort, ListSortValue };

export { listSortDirection, resolveListColumnOrder, resolveListSorting };
