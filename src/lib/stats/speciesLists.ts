/**
 * Analyse's lists of species for a hexagon: found around it but not in it, not recorded since a year, new since a
 * year, and threatened. Each compares whole species counts, which GBIF's GraphQL gives out in one request a list.
 */
import {
  facetsBySearches,
  speciesYearCounts,
  type BasisOfRecord,
  type FacetCount,
  type FacetSearch,
  type IucnCategory,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { introducedRange } from '~/lib/species/introduced';

/** A species in a list, with the records that put it there. */
export interface ListedSpecies {
  key: number;
  records: number;
  /** Its Red List category, in the threatened list. */
  category?: ThreatenedCategory;
}

/** Records the areas around must hold of a species before its absence here says something. */
const LEAST_NEARBY_RECORDS = 10;
/** Records a species needs on one side of the year, so one stray record or mistake doesn't list it. */
const LEAST_YEAR_RECORDS = 5;
/** Past this many species, a place is too large to compare: more than all of Brazil's, and several megabytes to load. */
const MOST_SPECIES = 200_000;
/** GBIF's years start well after this. */
const FIRST_YEAR = 1000;

/** The categories that count as threatened, worst first. */
export const THREATENED_CATEGORIES = ['CR', 'EN', 'VU'] as const satisfies readonly IucnCategory[];
export type ThreatenedCategory = (typeof THREATENED_CATEGORIES)[number];

/**
 * Records of living things seen in place. Fossils, zoo and garden animals and plants, museum specimens and mentions in
 * papers are left out, as a museum's cell would otherwise list its whole collection as threatened species living there.
 */
const SEEN_IN_PLACE: readonly BasisOfRecord[] = [
  'HUMAN_OBSERVATION',
  'MACHINE_OBSERVATION',
  'OBSERVATION',
  'OCCURRENCE',
  'MATERIAL_SAMPLE',
];

/** The place has more species than can be compared. */
export class TooManySpeciesError extends Error {
  constructor() {
    super(`More than ${MOST_SPECIES} species to compare`);
    this.name = 'TooManySpeciesError';
  }
}

type SpeciesCounts = Map<number, number>;

/** The search for every species in a place, most recorded first. */
function speciesSearch(filter: OccurrenceFilter): FacetSearch {
  return { filter, field: 'speciesKey', size: MOST_SPECIES };
}

/** A search's species with their records. A full answer may lack some, and would list species wrongly as missing. */
function toSpeciesCounts(counts: readonly FacetCount[]): SpeciesCounts {
  if (counts.length >= MOST_SPECIES) throw new TooManySpeciesError();
  return new Map(counts.map(({ name, count }) => [Number(name), count]));
}

/** Every species in each of two places, from one request. */
async function speciesInBoth(
  one: OccurrenceFilter,
  other: OccurrenceFilter,
  signal: AbortSignal,
): Promise<[SpeciesCounts, SpeciesCounts]> {
  const [first, second] = await facetsBySearches([speciesSearch(one), speciesSearch(other)], signal);
  return [toSpeciesCounts(first!), toSpeciesCounts(second!)];
}

/** The species with at least `least` records in one set of counts that another lacks, most recorded first. */
function missingFrom(counts: SpeciesCounts, others: SpeciesCounts, least: number): ListedSpecies[] {
  return [...counts]
    .filter(([key, records]) => records >= least && !others.has(key))
    .map(([key, records]) => ({ key, records }));
}

/**
 * Species recorded in the areas around a place and never in it, most recorded first.
 * @param around The outlines of those areas, as WKT.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export async function nearbySpecies(
  place: OccurrenceFilter,
  around: readonly string[],
  signal: AbortSignal,
): Promise<ListedSpecies[]> {
  const [nearby, here] = await speciesInBoth({ ...place, geometry: around }, place, signal);
  return missingFrom(nearby, here, LEAST_NEARBY_RECORDS);
}

/**
 * A place's species up to the end of a year, and those after it. The place's own dates are dropped.
 * Both lists split at a year ask for this, so whichever loads second finds the first's answer in the HTTP cache.
 */
function speciesEitherSide(
  { eventDate: _eventDate, ...place }: OccurrenceFilter,
  year: number,
  signal: AbortSignal,
): Promise<[SpeciesCounts, SpeciesCounts]> {
  const thisYear = new Date().getFullYear();
  return speciesInBoth({ ...place, year: [FIRST_YEAR, year] }, { ...place, year: [year + 1, thisYear] }, signal);
}

/**
 * Species recorded in a place up to the end of a year and not since, most recorded first.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export async function speciesNotSince(
  place: OccurrenceFilter,
  year: number,
  signal: AbortSignal,
): Promise<ListedSpecies[]> {
  const [before, after] = await speciesEitherSide(place, year, signal);
  return missingFrom(before, after, LEAST_YEAR_RECORDS);
}

/**
 * Species first recorded in a place after a year, most recorded first.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export async function speciesNewSince(
  place: OccurrenceFilter,
  year: number,
  signal: AbortSignal,
): Promise<ListedSpecies[]> {
  const [before, after] = await speciesEitherSide(place, year, signal);
  return missingFrom(after, before, LEAST_YEAR_RECORDS);
}

/** The values wanted that the place's own filter also allows; all of them when it has no such filter. */
function allowed<Value>(wanted: readonly Value[], filtered: readonly unknown[] | undefined): readonly Value[] {
  return filtered?.length ? wanted.filter((value) => filtered.includes(value)) : wanted;
}

/** Whether a species lives in a country only because people brought it there. */
async function isIntroducedTo(country: string, key: number): Promise<boolean> {
  return (await introducedRange(key))?.introduced.includes(country) ?? false;
}

/** The threatened species of a place, and the country whose introduced species were left out. */
export interface ThreatenedList {
  species: ListedSpecies[];
  country: string | undefined;
}

/**
 * Threatened species seen in a place, worst category first, without those introduced to its country: a planted cedar
 * is no find. GBIF seldom says that a record is of a planted or captive one, so some of those still get in.
 * @throws TooManySpeciesError when there are too many to list.
 */
export async function threatenedSpecies(place: OccurrenceFilter, signal: AbortSignal): Promise<ThreatenedList> {
  const basisOfRecord = allowed(SEEN_IN_PLACE, place.basisOfRecord);
  const categories = allowed(THREATENED_CATEGORIES, place.iucn);
  // An empty filter would ask for every kind of record, not none.
  if (!basisOfRecord.length || !categories.length) return { species: [], country: undefined };

  const searches = categories.map((category) => speciesSearch({ ...place, basisOfRecord, iucn: [category] }));
  const mainCountry: FacetSearch = { filter: place, field: 'country', size: 1 };
  const [countries, ...byCategory] = await facetsBySearches([mainCountry, ...searches], signal);
  const found = byCategory.flatMap((counts, index) =>
    [...toSpeciesCounts(counts)].map(([key, records]) => ({ key, records, category: categories[index]! })),
  );

  // Out at sea there is no country.
  const country = countries![0]?.name;
  if (!country) return { species: found, country };
  const isIntroduced = await Promise.all(found.map(({ key }) => isIntroducedTo(country, key)));
  return { species: found.filter((_species, index) => !isIntroduced[index]), country };
}

/** The first and last years a species was recorded in a place. */
export interface YearsRecorded {
  first: number;
  last: number;
}

/** The first and last years each species was recorded in a place, from one request; one with no dated record is left out. */
export async function yearsRecorded(
  { eventDate: _eventDate, year: _year, ...place }: OccurrenceFilter,
  keys: readonly number[],
  signal: AbortSignal,
): Promise<Map<number, YearsRecorded>> {
  const recorded = new Map<number, YearsRecorded>();
  for (const [key, { years }] of await speciesYearCounts(keys, place, signal)) {
    if (years.size) recorded.set(key, { first: Math.min(...years.keys()), last: Math.max(...years.keys()) });
  }
  return recorded;
}
