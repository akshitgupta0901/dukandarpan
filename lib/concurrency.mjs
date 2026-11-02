/**
 * Runs `fn` over `items` with at most `limit` calls in flight, and returns the results in the
 * order of `items` (not the order they finish). `fn` should not throw: handle errors inside it
 * and return a result object, so one failure never hides the others. Pure apart from `fn`.
 */
export async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}
