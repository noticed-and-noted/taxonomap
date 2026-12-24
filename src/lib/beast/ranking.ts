/**
 * The order Birthday Beast's species are drawn in: shuffled, but always the same way for one birthday and place, so
 * a player's beast is theirs. Each species scores by itself, so one newly recorded there rarely changes the winner.
 */
import type { BeastPlace, Birthday } from './search';

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const FINAL_PRIME = 0x85ebca6b;

/** A 32-bit hash of a text (FNV-1a, then mixed so that near-identical texts land far apart). */
export function hashOf(text: string): number {
  let hash = FNV_OFFSET;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0)!, FNV_PRIME);
  hash = Math.imul(hash ^ (hash >>> 16), FINAL_PRIME);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** What decides a player's beast: their day and place. */
export function seedOf({ month, day }: Birthday, { lat, lng }: BeastPlace): string {
  return `${month}-${day}@${lat.toFixed(2)},${lng.toFixed(2)}`;
}

/** The items in the order the seed gives them. */
export function shuffledBy<Item>(items: readonly Item[], seed: string, idOf: (item: Item) => number): Item[] {
  return items
    .map((item) => ({ item, score: hashOf(`${seed}#${idOf(item)}`) }))
    .sort((first, second) => first.score - second.score)
    .map(({ item }) => item);
}
