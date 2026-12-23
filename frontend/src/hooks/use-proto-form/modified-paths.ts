import { isNonEmptyString } from "@/lib/value-guards";

interface ModifiedFieldTree {
  [segment: string]: ModifiedFieldTree | true;
}

const setModifiedPath = (target: ModifiedFieldTree, path: string) => {
  const segments = path.match(/[^.[\]]+/gu) ?? [];
  let current = target;

  for (const [index, segment] of segments.entries()) {
    if (index === segments.length - 1) {
      current[segment] = true;

      return;
    }

    const existing = current[segment];

    if (existing === true) {
      return;
    }

    if (!isModifiedFieldTree(existing)) {
      current[segment] = {};
    }

    const next = current[segment];

    if (!isModifiedFieldTree(next)) {
      return;
    }

    current = next;
  }
};

const clearModifiedPath = (target: ModifiedFieldTree, path: string) => {
  const segments = path.match(/[^.[\]]+/gu) ?? [];
  const [segment, ...rest] = segments;

  if (!isNonEmptyString(segment)) {
    return;
  }

  if (rest.length === 0) {
    Reflect.deleteProperty(target, segment);

    return;
  }

  const child = target[segment];

  if (!isModifiedFieldTree(child)) {
    return;
  }

  clearModifiedPath(child, rest.join("."));

  if (Object.keys(child).length === 0) {
    Reflect.deleteProperty(target, segment);
  }
};

const isModifiedFieldTree = (
  value: ModifiedFieldTree | true | undefined
): value is ModifiedFieldTree => typeof value === "object";

export { clearModifiedPath, type ModifiedFieldTree, setModifiedPath };
