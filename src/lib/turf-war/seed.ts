/** Chance that repeats: the same seed always gives the same numbers, so a town's hand is the same for everyone all day. */

/** A source of numbers from 0 up to (not including) 1, as `Math.random` is. */
export type RandomSource = () => number;

const UINT32_RANGE = 2 ** 32;

/** A 32-bit hash of a text (FNV-1a). */
function hashOf(text: string): number {
  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  let hash = FNV_OFFSET;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0)!, FNV_PRIME);
  return hash >>> 0;
}

/** Numbers that depend only on the seed text (the mulberry32 generator). */
export function seededRandom(seed: string): RandomSource {
  let state = hashOf(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

/** One of the items, picked by `random`; undefined when there are none. */
export function pickOne<Item>(items: readonly Item[], random: RandomSource): Item | undefined {
  return items[Math.floor(random() * items.length)];
}

/** The items in a random order (Fisher–Yates), leaving the original alone. */
export function shuffled<Item>(items: readonly Item[], random: RandomSource): Item[] {
  const order = [...items];
  for (let last = order.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [order[last], order[other]] = [order[other]!, order[last]!];
  }
  return order;
}

/** A date as YYYY-MM-DD in the viewer's own time zone, so new hands come at their midnight. */
export function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
