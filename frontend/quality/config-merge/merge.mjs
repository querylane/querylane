import createMerge from "@fastify/deepmerge";

/**
 * Merge configuration using only options understood by the pinned consumers.
 * @param {unknown} target Existing configuration.
 * @param {unknown} source Incoming configuration.
 * @param {{ arrayMerge?: (target: unknown[], source: unknown[]) => unknown[] }} [options] Pinned consumers' array replacement callback.
 * @returns {unknown} Merged configuration without prototype keys.
 */
export function merge(target, source, options = {}) {
  for (const key of Object.keys(options)) {
    if (key !== "arrayMerge") {
      throw new TypeError(`Unsupported configuration merge option: ${key}`);
    }
  }

  const { arrayMerge } = options;

  const mergeObjects = createMerge({
    symbols: true,
    ...(arrayMerge ? { mergeArray: () => arrayMerge } : {}),
  });

  return mergeObjects(target, source);
}

/**
 * Merge configuration fragments in order, starting with an empty object.
 * @param {unknown[]} values Ordered registry configuration fragments.
 * @param {Parameters<typeof merge>[2]} [options] Pinned consumers' array replacement callback.
 * @returns {unknown} Combined configuration.
 */
export function mergeAll(values, options) {
  if (!Array.isArray(values)) {
    throw new TypeError("Configuration merge requires an array");
  }

  return values.reduce((target, source) => merge(target, source, options), {});
}
