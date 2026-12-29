/**
 * What the panel asks GBIF about a selection: its records and species, a year against the five before it, and the
 * species new each year.
 */
import {
  facetsBySearches,
  MAX_FACET_SPECIES,
  MONTHS_IN_YEAR,
  namedOccurrenceFacets,
  speciesByYear,
  yearFigures,
  type OccurrenceFilter,
  type YearFigures,
} from '~/lib/gbif';
import { USUAL_YEARS } from './years';

/** The species of a place with more than this aren't listed whole: the answers would be megabytes each. */
export const MOST_LISTED_SPECIES = 20_000;
/** GBIF's years start well after this. */
const BEFORE_RECORDS = 1000;

/** A selection's records and species, and its records in each year of the chart. */
export interface SelectionTotals {
  records: number;
  /** GBIF's estimate, close but not exact for large counts. */
  species: number;
  years: ReadonlyMap<number, number>;
}

/**
 * Loads a selection's totals, in one request.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadTotals(filter: OccurrenceFilter, signal?: AbortSignal): Promise<SelectionTotals> {
  /** More than every year GBIF holds a record in (1500 to now). */
  const yearLimit = 600;
  const answer = await namedOccurrenceFacets(filter, ['year'], {
    facetLimit: yearLimit,
    distinct: ['speciesKey'],
    ...(signal && { signal }),
  });
  return {
    records: answer.count,
    species: answer.distinct!.speciesKey,
    years: new Map(answer.facets.year.map(({ name, count }) => [Number(name), count])),
  };
}

/** A figure in a year and in a usual one, which is the average of the five before it. */
export interface AgainstUsual {
  value: number;
  usual: number;
}

/** A year's figures, each against a usual year's. */
export interface YearComparison {
  records: AgainstUsual;
  species: AgainstUsual;
  months: AgainstUsual[];
}

const NOTHING: YearFigures = { records: 0, species: 0, months: Array<number>(MONTHS_IN_YEAR).fill(0) };

/** The five years before one. */
const yearsBefore = (year: number) =>
  Array.from({ length: USUAL_YEARS }, (_unused, index) => year - USUAL_YEARS + index);

/** A figure in a year against its average over the five before, where a year with no records counts as none. */
export function againstUsual(year: number, figureOf: (year: number) => number): AgainstUsual {
  const total = yearsBefore(year).reduce((sum, earlier) => sum + figureOf(earlier), 0);
  return { value: figureOf(year), usual: total / USUAL_YEARS };
}

/**
 * Loads a year's figures and the five years' before it, in one request.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadYearComparison(
  filter: OccurrenceFilter,
  year: number,
  signal?: AbortSignal,
): Promise<YearComparison> {
  const figures = await yearFigures(filter, [year - USUAL_YEARS, year], signal);
  const compare = (figureOf: (figures: YearFigures) => number) =>
    againstUsual(year, (each) => figureOf(figures.get(each) ?? NOTHING));
  return {
    records: compare(({ records }) => records),
    species: compare(({ species }) => species),
    months: NOTHING.months.map((_none, month) => compare(({ months }) => months[month]!)),
  };
}

/**
 * Loads how many species were recorded in a place for the first time in a year, against a usual one.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadNewSpecies(
  filter: OccurrenceFilter,
  year: number,
  signal?: AbortSignal,
): Promise<AgainstUsual> {
  const first = year - USUAL_YEARS;
  const earlier = { ...filter, year: [BEFORE_RECORDS, first - 1] as [number, number] };
  const [before, byYear] = await Promise.all([
    facetsBySearches([{ filter: earlier, field: 'speciesKey', size: MAX_FACET_SPECIES }], signal),
    speciesByYear(filter, [first, year], signal),
  ]);
  const seen = new Set(before[0]!.map(({ name }) => Number(name)));
  const firsts = new Map<number, number>();
  for (const each of [...yearsBefore(year), year]) {
    const fresh = (byYear.get(each) ?? []).filter((key) => !seen.has(key));
    firsts.set(each, fresh.length);
    fresh.forEach((key) => seen.add(key));
  }
  return againstUsual(year, (each) => firsts.get(each)!);
}

/** How far a figure is from a usual year's, in whole percent; null when a usual year has none to compare with. */
export function changePercent({ value, usual }: AgainstUsual): number | null {
  return usual ? Math.round((value / usual - 1) * 100) : null;
}
