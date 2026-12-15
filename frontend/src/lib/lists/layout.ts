interface ListSort {
  desc: boolean;
  id: string;
}

type ListSortValue = string | number | bigint | boolean | null | undefined;

const resolveListColumnOrder = (
  order: readonly string[] | undefined,
  available: readonly string[]
) => {
  const known = new Set(available);

  return [
    ...new Set([...(order ?? []).filter((id) => known.has(id)), ...available]),
  ] satisfies string[];
};

const resolveListSorting = (
  sorting: readonly ListSort[],
  available: readonly string[]
) => {
  const known = new Set(available);
  const seen = new Set<string>();

  return sorting.filter(({ id }) => {
    if (!known.has(id) || seen.has(id)) {
      return false;
    }

    seen.add(id);

    return true;
  });
};

const listSortDirection = (id: string, sorting: readonly ListSort[]) => {
  const current = sorting.find((sort) => sort.id === id);

  if (current?.desc === true) {
    return "descending";
  }

  return current ? "ascending" : undefined;
};

export type { ListSort, ListSortValue };

export { listSortDirection, resolveListColumnOrder, resolveListSorting };
