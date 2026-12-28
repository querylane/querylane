// Measurement order is part of the protocol: parallel execution invalidates pairs.
export function profileSeries<T, R>(
  items: readonly T[],
  collect: (item: T) => Promise<R>
): Promise<R[]> {
  async function appendSample(pending: Promise<R[]>, item: T): Promise<R[]> {
    const results = await pending;
    results.push(await collect(item));
    return results;
  }

  return items.reduce<Promise<R[]>>(
    (pending, item) => appendSample(pending, item),
    Promise.resolve([])
  );
}
