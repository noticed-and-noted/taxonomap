/** Areas side by side: how many species they share, and how many each would have if recorded equally. */
import type { AreaSpecies } from './data';
import { rarefy } from './rarefy';

/** How many species are recorded in every one of the areas. */
export function countShared(areas: readonly AreaSpecies[]): number {
  const [first, ...others] = areas.map((area) => new Set(area.counts.map((species) => species.name)));
  if (!first) return 0;
  return [...first].filter((name) => others.every((names) => names.has(name))).length;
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
