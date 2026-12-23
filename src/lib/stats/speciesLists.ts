/**
 * Analyse's lists of species for a hexagon: found around it but not in it, not recorded since a year, new since a
 * year, and threatened. Each compares whole species counts, which GBIF pages 1,000 at a time and refuses when many
 * are asked for at once, so every list waits its turn and asks for one page after another.
 */
import pLimit from 'p-limit';
import {
  FACET_PAGE_SIZE,
  GREATEST_FACET_OFFSET,
  occurrenceFacets,
  type BasisOfRecord,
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
/** Past this many species, a place is too large to compare, as GBIF gives out no more of them. */
const MOST_SPECIES = GREATEST_FACET_OFFSET + FACET_PAGE_SIZE;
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

const listQueue = pLimit(1);
const yearQueue = pLimit(1);

/** Every species in a place with its records, most recorded first. */
async function speciesCounts(filter: OccurrenceFilter, signal: AbortSignal, least?: number): Promise<SpeciesCounts> {
  const counts: SpeciesCounts = new Map();
  let facetOffset = 0;
  let pageLength: number;
  do {
    if (facetOffset > GREATEST_FACET_OFFSET) throw new TooManySpeciesError();
    const { facets } = await occurrenceFacets(filter, ['speciesKey'], {
      facetLimit: FACET_PAGE_SIZE,
      facetOffset,
      facetLeast: least,
      signal,
    });
    const page = facets['speciesKey'] ?? [];
    for (const { name, count } of page) counts.set(Number(name), count);
    pageLength = page.length;
    // Not the count of species so far: GBIF can give one with as many records as another again on the next page.
    facetOffset += FACET_PAGE_SIZE;
  } while (pageLength === FACET_PAGE_SIZE);
  return counts;
}

/** The species of one set of counts that another lacks, most recorded first. */
function missingFrom(counts: SpeciesCounts, others: SpeciesCounts): ListedSpecies[] {
  return [...counts].filter(([key]) => !others.has(key)).map(([key, records]) => ({ key, records }));
}

/** Runs a list's requests once the lists before it are done; one no longer wanted is skipped. */
function inTurn<Result>(signal: AbortSignal, load: () => Promise<Result>, queue = listQueue): Promise<Result> {
  return queue(() => {
    signal.throwIfAborted();
    return load();
  });
}

/**
 * Species recorded in the areas around a place and never in it, most recorded first.
 * @param around The outlines of those areas, as WKT.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export function nearbySpecies(
  place: OccurrenceFilter,
  around: readonly string[],
  signal: AbortSignal,
): Promise<ListedSpecies[]> {
  return inTurn(signal, async () => {
    const nearby = await speciesCounts({ ...place, geometry: around }, signal, LEAST_NEARBY_RECORDS);
    // With none around there is nothing to compare, so the place's own species needn't be fetched.
    return nearby.size ? missingFrom(nearby, await speciesCounts(place, signal)) : [];
  });
}

/** A place's records up to the end of a year, and those after it. The place's own dates are dropped. */
function splitAt({ eventDate: _eventDate, ...place }: OccurrenceFilter, year: number) {
  const thisYear = new Date().getFullYear();
  return {
    before: { ...place, year: [FIRST_YEAR, year] as const },
    after: { ...place, year: [year + 1, thisYear] as const },
  };
}

/**
 * Species recorded in a place up to the end of a year and not since, most recorded first.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export function speciesNotSince(place: OccurrenceFilter, year: number, signal: AbortSignal): Promise<ListedSpecies[]> {
  const { before, after } = splitAt(place, year);
  return inTurn(signal, async () =>
    missingFrom(await speciesCounts(before, signal, LEAST_YEAR_RECORDS), await speciesCounts(after, signal)),
  );
}

/**
 * Species first recorded in a place after a year, most recorded first.
 * @throws TooManySpeciesError when there are too many to compare.
 */
export function speciesNewSince(place: OccurrenceFilter, year: number, signal: AbortSignal): Promise<ListedSpecies[]> {
  const { before, after } = splitAt(place, year);
  return inTurn(signal, async () =>
    missingFrom(await speciesCounts(after, signal, LEAST_YEAR_RECORDS), await speciesCounts(before, signal)),
  );
}

/** The values wanted that the place's own filter also allows; all of them when it has no such filter. */
function allowed<Value>(wanted: readonly Value[], filtered: readonly unknown[] | undefined): readonly Value[] {
  return filtered?.length ? wanted.filter((value) => filtered.includes(value)) : wanted;
}

/** The country most of a place's records are in, or undefined out at sea. */
async function mainCountry(place: OccurrenceFilter, signal: AbortSignal): Promise<string | undefined> {
  const { facets } = await occurrenceFacets(place, ['country'], { facetLimit: 1, signal });
  return facets['country']?.[0]?.name;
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
export function threatenedSpecies(place: OccurrenceFilter, signal: AbortSignal): Promise<ThreatenedList> {
  return inTurn(signal, async () => {
    const basisOfRecord = allowed(SEEN_IN_PLACE, place.basisOfRecord);
    const categories = allowed(THREATENED_CATEGORIES, place.iucn);
    const found: ListedSpecies[] = [];
    // An empty filter would ask for every kind of record, not none.
    for (const category of basisOfRecord.length ? categories : []) {
      const counts = await speciesCounts({ ...place, basisOfRecord, iucn: [category] }, signal);
      found.push(...[...counts].map(([key, records]) => ({ key, records, category })));
    }
    const country = found.length ? await mainCountry(place, signal) : undefined;
    if (!country) return { species: found, country };
    const isIntroduced = await Promise.all(found.map(({ key }) => isIntroducedTo(country, key)));
    return { species: found.filter((_species, index) => !isIntroduced[index]), country };
  });
}

/** The first and last years a species was recorded in a place, or null when no record has a year. */
export function yearsRecorded(
  { eventDate: _eventDate, year: _year, ...place }: OccurrenceFilter,
  key: number,
  signal: AbortSignal,
): Promise<{ first: number; last: number } | null> {
  const load = async () => {
    const { facets } = await occurrenceFacets({ ...place, speciesKeys: [key] }, ['year'], {
      facetLimit: FACET_PAGE_SIZE,
      signal,
    });
    const years = (facets['year'] ?? []).map(({ name }) => Number(name));
    return years.length ? { first: Math.min(...years), last: Math.max(...years) } : null;
  };
  return inTurn(signal, load, yearQueue);
}
