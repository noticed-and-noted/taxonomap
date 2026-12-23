/**
 * What Areas mode asks GBIF about an area. A summary is one facet request, and one more for threatened species; the
 * species list compared between areas is one request for each thousand species.
 */
import {
  FACET_PAGE_SIZE,
  monthCounts,
  MONTHS_IN_YEAR,
  namedOccurrenceFacets,
  occurrenceFacets,
  type FacetCount,
  type IucnCategory,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { areaCounts } from '~/lib/areaCounts';
import type { PlotBar } from '~/lib/species/charts';
import { namedClasses } from '~/lib/species/groups';
import { areaWkt, type AreaShape } from './model';

/** The Red List categories of a threatened species. */
const THREATENED: readonly IucnCategory[] = ['CR', 'EN', 'VU'];

/** More than every year GBIF holds a record in (1500 to now). */
const YEAR_LIMIT = 600;
const GROUP_LIMIT = 12;
const DATASET_LIMIT = 6;

/** Pages of species read for a comparison: enough for almost any area someone would draw. */
const MAX_SPECIES_PAGES = 5;

/** The most species of an area a comparison reads. */
export const MAX_COMPARED_SPECIES = MAX_SPECIES_PAGES * FACET_PAGE_SIZE;

/** What an area holds, under the map's filters. */
export interface AreaSummary {
  records: number;
  /** Distinct species: GBIF's estimate, close but not exact for large counts. */
  species: number;
  /** Species the Red List calls critically endangered, endangered or vulnerable, as GBIF marks its records. */
  threatened: number;
  /** [year, records], oldest first. */
  years: [number, number][];
  /** Records in each month, January first. */
  months: number[];
  /** The most recorded classes. */
  groups: PlotBar[];
  /** The datasets with the most records. */
  datasets: PlotBar[];
}

/** An area's species with their records, most recorded first. */
export interface AreaSpecies {
  counts: FacetCount[];
  /** False when the area holds more species than are read. */
  isWhole: boolean;
}

/** An area's records under the map's filters, leaving out those of species looked for and not found. */
export function areaFilter(shape: AreaShape, filter: OccurrenceFilter): OccurrenceFilter {
  return { ...filter, geometry: areaWkt(shape), presentOnly: true };
}

/** How many threatened species a filter matches; its own Red List categories still apply. */
async function threatenedSpecies(filter: OccurrenceFilter, signal?: AbortSignal): Promise<number> {
  const asked = filter.iucn;
  const categories = asked?.length ? THREATENED.filter((category) => asked.includes(category)) : THREATENED;
  if (!categories.length) return 0;
  return (await areaCounts({ ...filter, iucn: categories }, signal)).species;
}

/**
 * Everything the overview of an area shows.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadAreaSummary(filter: OccurrenceFilter, signal?: AbortSignal): Promise<AreaSummary> {
  const [answer, threatened] = await Promise.all([
    namedOccurrenceFacets(filter, ['year', 'month', 'classKey', 'datasetKey'], {
      limits: { year: YEAR_LIMIT, month: MONTHS_IN_YEAR, classKey: GROUP_LIMIT, datasetKey: DATASET_LIMIT },
      distinct: ['speciesKey'],
      ...(signal && { signal }),
    }),
    threatenedSpecies(filter, signal),
  ]);
  const groups = await namedClasses(answer.facets.classKey);
  const years = answer.facets.year.map(({ name, count }): [number, number] => [Number(name), count]);
  return {
    records: answer.count,
    species: answer.distinct!.speciesKey,
    threatened,
    years: years.sort(([left], [right]) => left - right),
    months: monthCounts(answer.facets.month),
    groups: groups.map((group) => ({ label: group.common ?? group.name, value: group.records })),
    datasets: answer.facets.datasetKey.map(({ name, label, count }) => ({
      label: label ?? name,
      value: count,
      href: `https://www.gbif.org/dataset/${name}`,
    })),
  };
}

/**
 * An area's species with their records, up to MAX_COMPARED_SPECIES of them.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadAreaSpecies(filter: OccurrenceFilter, signal?: AbortSignal): Promise<AreaSpecies> {
  const counts: FacetCount[] = [];
  for (let page = 0; page < MAX_SPECIES_PAGES; page++) {
    const { facets } = await occurrenceFacets(filter, ['speciesKey'], {
      facetLimit: FACET_PAGE_SIZE,
      facetOffset: page * FACET_PAGE_SIZE,
      ...(signal && { signal }),
    });
    const found = facets['speciesKey'] ?? [];
    counts.push(...found);
    if (found.length < FACET_PAGE_SIZE) return { counts, isWhole: true };
  }
  return { counts, isWhole: false };
}
