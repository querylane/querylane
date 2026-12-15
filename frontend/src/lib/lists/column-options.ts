interface ListColumnOption {
  id: string;
  label: string;
  required?: boolean;
  sortable?: boolean;
}

const resolveListColumns = (
  selection: readonly string[] | undefined,
  available: readonly string[],
  required: readonly string[] = []
) => {
  const availableSet = new Set(available);
  const selected = new Set(selection?.filter((id) => availableSet.has(id)));
  const requiredSet = new Set(required);

  return selected.size > 0
    ? available.filter((id) => selected.has(id) || requiredSet.has(id))
    : [...available];
};

export type { ListColumnOption };

export { resolveListColumns };
