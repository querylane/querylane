import { isNonEmptyString } from "@/lib/value-guards";

const MAX_DERIVED_CACHE_ENTRIES = 200;
const objectIdentityCache = new WeakMap<object, string>();
let nextObjectIdentity = 0;

interface QueryDataResult<T> {
  data: T | undefined;
}

const objectIdentityKey = (value: object | undefined) => {
  if (!value) {
    return "none";
  }

  const cached = objectIdentityCache.get(value);

  if (isNonEmptyString(cached)) {
    return cached;
  }

  nextObjectIdentity += 1;

  const nextKey = String(nextObjectIdentity);

  objectIdentityCache.set(value, nextKey);

  return nextKey;
};

const queryDataIdentityKey = <T extends object>(
  queries: QueryDataResult<T>[]
) => queries.map((query) => objectIdentityKey(query.data)).join("|");

const rememberDerived = <T>(cache: Map<string, T>, key: string, value: T) => {
  if (cache.size >= MAX_DERIVED_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;

    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }

  cache.set(key, value);

  return value;
};

export type { QueryDataResult };

export { objectIdentityKey, queryDataIdentityKey, rememberDerived };
