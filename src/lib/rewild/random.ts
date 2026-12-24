/** Chance that repeats: the same seed, year and purpose always give the same number, so a shared valley replays exactly. */

/** A whole number from any mix of numbers and words. */
export function hash(...parts: (number | string)[]): number {
  let value = 2166136261;
  for (const character of parts.join('|')) {
    value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  }
  value = Math.imul(value ^ (value >>> 15), 2246822507);
  value = Math.imul(value ^ (value >>> 13), 3266489909);
  return (value ^ (value >>> 16)) >>> 0;
}

/** A number from 0 up to 1. */
export const chance = (...parts: (number | string)[]): number => hash(...parts) / 2 ** 32;

/** One of the items, each as likely as its weight. Undefined when none has any. */
export function weighted<Item extends { weight: number }>(items: readonly Item[], roll: number): Item | undefined {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let left = roll * total;
  return items.find((item) => item.weight > 0 && (left -= item.weight) < 0);
}
