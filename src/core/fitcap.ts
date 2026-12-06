// Large faces are fitted from a uniform stride of the points that passed the
// distance test. The stored selection stays complete. 20,000 samples keep the
// least-squares result inside the noise of a full fit on a dense scan.

export const FIT_POINT_CAP = 20_000;

/** Every k-th item, with k chosen so the result has at most `cap` entries. */
export function uniformStride<T>(items: T[], cap = FIT_POINT_CAP): T[] {
  if (items.length <= cap) return items;
  const step = Math.ceil(items.length / cap);
  const out: T[] = [];
  for (let i = 0; i < items.length; i += step) out.push(items[i]);
  return out;
}
