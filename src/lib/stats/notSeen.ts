/**
 * Species recorded in a cell before but not lately. A long gap can mean a species has gone, or only that nobody
 * has looked for it, so the Stats tab says both.
 */
import type { SpeciesRecords } from './neighbourhood';

/** Spans, in years, the viewer can pick: "not seen for 5, 10 or 20 years". */
export const NOT_SEEN_SPANS = [5, 10, 20] as const;
export type NotSeenSpan = (typeof NOT_SEEN_SPANS)[number];
export const DEFAULT_NOT_SEEN_SPAN: NotSeenSpan = 10;

/** Species whose last year is looked up: the best recorded, as a species known from one old record says little. */
const LOOKED_UP_SPECIES = 30;
/** Species listed. */
const SHOWN_SPECIES = 8;

/** A species not seen lately, and when it last was. */
export interface NotSeenSpecies extends SpeciesRecords {
  lastYear: number;
}

/** The first year that counts as lately, for a span ending this year. */
export function sinceYear(span: NotSeenSpan, thisYear: number): number {
  return thisYear - span + 1;
}

/**
 * Species recorded here but not among those recorded lately, the best recorded first, as many as are worth
 * looking up the last year of.
 */
export function notSeenCandidates(
  allSpecies: readonly SpeciesRecords[],
  recentKeys: ReadonlySet<number>,
): SpeciesRecords[] {
  return allSpecies
    .filter((species) => !recentKeys.has(species.key))
    .sort((first, second) => second.records - first.records)
    .slice(0, LOOKED_UP_SPECIES);
}

/** The species to list, longest gap first; species with no dated record are left out, as their gap is unknown. */
export function longestGaps(species: readonly (SpeciesRecords & { lastYear: number | null })[]): NotSeenSpecies[] {
  return species
    .filter((entry): entry is NotSeenSpecies => entry.lastYear !== null)
    .sort((first, second) => first.lastYear - second.lastYear || second.records - first.records)
    .slice(0, SHOWN_SPECIES);
}
