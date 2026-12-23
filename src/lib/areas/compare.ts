/** Areas side by side: which species they share, and how many each would have if recorded equally. */
import type { FacetCount } from '~/lib/gbif';
import type { AreaSpecies } from './data';
import { rarefy } from './rarefy';

/** Two areas' species parted into those in both and those in only one, most recorded first. */
export interface SpeciesOverlap {
  onlyFirst: FacetCount[];
  /** Each with its records in the two areas together. */
  both: FacetCount[];
  onlySecond: FacetCount[];
  /** The share of all their species found in both (the Jaccard index), 0 to 1. */
  similarity: number;
}

/** Parts two areas' species into shared and not. */
export function speciesOverlap(first: readonly FacetCount[], second: readonly FacetCount[]): SpeciesOverlap {
  const inFirst = new Set(first.map((species) => species.name));
  const inSecond = new Map(second.map((species) => [species.name, species.count]));
  const both = first
    .filter((species) => inSecond.has(species.name))
    .map(({ name, count }) => ({ name, count: count + inSecond.get(name)! }))
    .sort((left, right) => right.count - left.count);
  const onlyFirst = first.filter((species) => !inSecond.has(species.name));
  const onlySecond = second.filter((species) => !inFirst.has(species.name));
  const total = both.length + onlyFirst.length + onlySecond.length;
  return { onlyFirst, both, onlySecond, similarity: total ? both.length / total : 0 };
}

/** Each area's species in a random draw of the same number of its records. */
export interface EqualDraw {
  /** The records drawn: as many as the least recorded area has. */
  draw: number;
  /** The species expected in it, in the areas' order; null for an area with no records. */
  species: (number | null)[];
}

/**
 * How many species each area would show had all been recorded as little as the least recorded one.
 * @returns Null when it can't be worked out: fewer than two areas have records, or a species list is cut short.
 */
export function equalDraw(areas: readonly AreaSpecies[]): EqualDraw | null {
  const recorded = areas.filter((area) => area.counts.length > 0);
  if (recorded.length < 2 || areas.some((area) => !area.isWhole)) return null;
  const countsOf = (area: AreaSpecies) => area.counts.map((species) => species.count);
  const draw = Math.min(...recorded.map((area) => countsOf(area).reduce((sum, count) => sum + count, 0)));
  return { draw, species: areas.map((area) => (area.counts.length ? rarefy(countsOf(area), draw) : null)) };
}
