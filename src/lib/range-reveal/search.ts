/** What Range Reveal's guess box suggests: species only, with every answer findable whatever GBIF's search returns. */
import { matchHit } from '~/lib/data/name-index';
import type { NameHit } from '~/lib/gbif';
import { PUZZLES } from './puzzles';

/** Shorter text matches too much to suggest anything. */
const MIN_QUERY_LENGTH = 2;

/** The game's own species that match, as search hits: many are too little recorded to be in the search index. */
function gameSpecies(text: string): NameHit[] {
  return PUZZLES.map(({ key, commonName, scientificName }): NameHit => {
    return { key, commonName, scientificName, rank: 'SPECIES', source: 'index' };
  }).filter((hit) => matchHit(hit, text).score > 0);
}

/**
 * The species to suggest for what's typed, best match first.
 * @param hits What the app's search found.
 * @param guessed Keys already guessed, left out.
 */
export function suggestedSpecies(
  hits: readonly NameHit[],
  text: string,
  guessed: ReadonlySet<number | null>,
  max: number,
): NameHit[] {
  if (text.trim().length < MIN_QUERY_LENGTH) return [];
  const byKey = new Map([...gameSpecies(text), ...hits].map((hit) => [hit.key, hit]));
  return [...byKey.values()]
    .filter((hit) => hit.rank === 'SPECIES' && !guessed.has(hit.key))
    .map((hit) => ({ hit, score: matchHit(hit, text).score }))
    .sort((left, right) => right.score - left.score)
    .slice(0, max)
    .map(({ hit }) => hit);
}
