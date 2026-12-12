/**
 * GBIF's GraphQL API, for what the REST API needs many requests for: facets
 * that carry each taxon's name or dataset's title, the first records of each
 * of many taxa, many taxa's common names, and publishers with their record counts. Queries go as GET, so the HTTP cache, request sharing,
 * retries and the build's disk cache all apply, and the browser may cache
 * them (GBIF sends max-age).
 */
import { normalise } from '~/lib/data/name-index';
import { HOUR } from '~/lib/util/time';
import { GBIF_GRAPHQL_BASE } from './config';
import { http } from './http';
import { filterToParams, type FacetField, type OccurrenceFilter } from './occurrence';
import type { Params } from './params';
import type { FacetCount, Occurrence, OrganizationSuggestion, Rank, VernacularName } from './types';

export type Predicate =
  | { type: 'and' | 'or'; predicates: Predicate[] }
  | { type: 'equals'; key: string; value: string }
  | { type: 'in'; key: string; values: string[] }
  | { type: 'like'; key: string; value: string }
  | { type: 'within'; geometry: string };

/** A facet value with its taxon's scientific name or dataset's title, when GBIF has one. */
export interface NamedFacetCount extends FacetCount {
  label?: string;
}

/** A taxon's first matching records, and GBIF's scientific name for it. */
export interface TaxonRecords {
  name?: string;
  /** How many records match, when the search asked for it (firstRecordsBySearches). */
  count?: number;
  records: Occurrence[];
}

/** The envelope of every GraphQL answer: data, errors, or (when part of it failed) both. */
interface GraphqlResponse<T> {
  data?: T | null;
  errors?: { message: string }[];
}

/** One facet value as GraphQL sends it, with the label its selection asked for. */
interface FacetBucket {
  key: string | number;
  count: number;
  taxon?: { scientificName?: string } | null;
  dataset?: { title?: string } | null;
}

/** One taxon facet value with its first records (firstRecordsByTaxon). */
interface RecordsBucket {
  key: string;
  count?: number;
  taxon?: { scientificName?: string } | null;
  occurrences: { documents: { results: GraphqlRecord[] } };
}

/** A record as GraphQL sends it, with nulls for missing values. */
type GraphqlRecord = { [Field in keyof Occurrence]?: Occurrence[Field] | null };

/** REST facet names GraphQL spells differently. */
const GRAPHQL_FACET: Partial<Record<FacetField, string>> = { country: 'countryCode' };

/** The facet that buckets records by their taxon at each rank. */
const RANK_FACET: Partial<Record<Rank, FacetField>> = {
  KINGDOM: 'kingdomKey',
  PHYLUM: 'phylumKey',
  CLASS: 'classKey',
  ORDER: 'orderKey',
  FAMILY: 'familyKey',
  GENUS: 'genusKey',
  SPECIES: 'speciesKey',
};

const DEFAULT_FACET_LIMIT = 200;

/** The record fields batched lookups read: enough for an iNaturalist match and for usableImages. */
const RECORD_FIELDS =
  'key datasetKey taxonID license rightsHolder publisher ' +
  'media { type identifier license creator rightsHolder publisher }';

/**
 * GBIF's search predicate for REST query parameters. A range ("1990,2000",
 * "2020-01-01,*") stays one `equals` string, which GBIF reads exactly as REST
 * does; its `range` predicate counts dates differently.
 */
export function toPredicate(params: Params): { type: 'and'; predicates: Predicate[] } {
  const predicates: Predicate[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (key === 'geometry') predicates.push(geometryPredicate(value));
    else if (Array.isArray(value)) predicates.push({ type: 'in', key, values: value.map(String) });
    else predicates.push({ type: 'equals', key, value: String(value) });
  }
  return { type: 'and', predicates };
}

/** One polygon, or several OR'd (as REST ORs repeated geometry params). */
function geometryPredicate(value: Params[string]): Predicate {
  const polygons = (Array.isArray(value) ? value : [value]).map(String);
  const withins = polygons.map((geometry): Predicate => ({ type: 'within', geometry }));
  return withins.length === 1 ? withins[0]! : { type: 'or', predicates: withins };
}

/** True when GBIF answered with data; a body of only errors is a failure to retry, never to cache. */
function hasData(body: unknown): boolean {
  return !!(body as GraphqlResponse<unknown> | null)?.data;
}

/** True when every top-level field came back: GBIF answers a field it failed on (a 400 or 5xx upstream) with null. */
function isFullyAnswered(body: unknown): boolean {
  const data = (body as GraphqlResponse<Record<string, unknown>> | null)?.data;
  return !!data && Object.values(data).every((field) => field !== null);
}

/**
 * Runs one GraphQL query.
 * @param options.isComplete Whether a 200 body is a real answer; anything else is retried and never cached.
 * @throws GbifUnavailableError when GBIF keeps answering with errors, and the HTTP client's errors.
 */
async function runQuery<T>(
  query: string,
  variables: object,
  options: { signal?: AbortSignal | undefined; isComplete?: (body: unknown) => boolean } = {},
): Promise<T> {
  const { signal, isComplete = isFullyAnswered } = options;
  const response = await http().getJson<GraphqlResponse<T>>(
    `${GBIF_GRAPHQL_BASE}/graphql`,
    { query, variables: JSON.stringify(variables) },
    { ttlMs: HOUR, isComplete, ...(signal && { signal }) },
  );
  return response.data as T;
}

/** What GBIF can attach to a facet's values: the taxon's name, or the dataset's title. */
function labelSelection(field: FacetField): string {
  if (Object.values(RANK_FACET).includes(field)) return ' taxon { scientificName }';
  return field === 'datasetKey' ? ' dataset { title }' : '';
}

/** One facet's selection: counts, plus the name or title GBIF can attach. */
function facetSelection(field: FacetField, size: number): string {
  return `${GRAPHQL_FACET[field] ?? field}(size: ${size}) { key count${labelSelection(field)} }`;
}

/** A facet bucket as the REST API's facet count, with its label. */
function toNamedCount(bucket: FacetBucket): NamedFacetCount {
  const label = bucket.taxon?.scientificName ?? bucket.dataset?.title;
  // Year and month keys come back as numbers; REST (and every caller) has strings.
  return { name: String(bucket.key), count: bucket.count, ...(label && { label }) };
}

/**
 * Like occurrenceFacets, but each taxon facet value carries its scientific
 * name and each dataset its title, so callers need no lookup per value.
 * Facets come back under their REST names.
 */
export async function namedOccurrenceFacets<Field extends FacetField>(
  filter: OccurrenceFilter,
  facets: readonly Field[],
  options: { facetLimit?: number; limits?: Partial<Record<FacetField, number>>; signal?: AbortSignal } = {},
): Promise<{ count: number; facets: Record<Field, NamedFacetCount[]> }> {
  const sizeOf = (field: FacetField) => options.limits?.[field] ?? options.facetLimit ?? DEFAULT_FACET_LIMIT;
  const selections = facets.map((field) => facetSelection(field, sizeOf(field))).join(' ');
  const query = `
    query Facets($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        documents(size: 0) { total }
        facet { ${selections} }
      }
    }`;

  const data = await runQuery<{
    occurrenceSearch: { documents: { total: number }; facet: Record<string, FacetBucket[] | null> };
  }>(query, { predicate: toPredicate(filterToParams(filter)) }, { signal: options.signal });

  const { documents, facet } = data.occurrenceSearch;
  const byField = facets.map((field) => [field, (facet[GRAPHQL_FACET[field] ?? field] ?? []).map(toNamedCount)]);
  return { count: documents.total, facets: Object.fromEntries(byField) as Record<Field, NamedFacetCount[]> };
}

/** Countries a facet can return (there are about 250). */
const COUNTRY_FACET_SIZE = 300;
/** More than every year GBIF holds a record in (1500 to now). */
const YEAR_FACET_SIZE = 600;

/** One country's records by year, as GraphQL nests them. */
interface CountryYearsBucket {
  key: string;
  count: number;
  occurrences: { facet: { year: FacetBucket[] | null } };
}

/** A country's records matching a filter: how many, and how many in each year (records without a year aren't). */
export interface CountryYears {
  count: number;
  years: Map<number, number>;
}

/**
 * Each country's records (ISO codes) matching a filter, by year, from one request: the year facet nested in
 * each country's bucket, where the REST API needs a search per year.
 */
export async function countryYearCounts(
  filter: OccurrenceFilter,
  options: { signal?: AbortSignal } = {},
): Promise<Map<string, CountryYears>> {
  const query = `
    query CountryYears($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        facet { countryCode(size: ${COUNTRY_FACET_SIZE}) { key count occurrences { facet { year(size: ${YEAR_FACET_SIZE}) { key count } } } } }
      }
    }`;
  const data = await runQuery<{ occurrenceSearch: { facet: { countryCode: CountryYearsBucket[] | null } } }>(
    query,
    { predicate: toPredicate(filterToParams(filter)) },
    { signal: options.signal },
  );
  const countries = data.occurrenceSearch.facet.countryCode ?? [];
  return new Map(
    countries.map((country) => [
      country.key,
      {
        count: country.count,
        years: new Map((country.occurrences.facet.year ?? []).map((bucket) => [Number(bucket.key), bucket.count])),
      },
    ]),
  );
}

/** Whether firstRecordsByTaxon can batch taxa of this rank. */
export function canBatchRank(rank: Rank): boolean {
  return rank in RANK_FACET;
}

/** The records selection of a taxon facet's buckets: the first `perTaxon` of each taxon's records. */
const recordsSelection = (perTaxon: number) =>
  `occurrences { documents(size: ${perTaxon}) { results { ${RECORD_FIELDS} } } }`;

/** The predicate for the records of `keys` that match `filter`. */
function taxaPredicate(keys: readonly number[], filter: OccurrenceFilter & { license?: readonly string[] }) {
  const { license, ...occurrenceFilter } = filter;
  return toPredicate({ ...filterToParams({ ...occurrenceFilter, taxonKeys: keys }), license });
}

/**
 * The first few records of each taxon (all of one rank) that match a filter,
 * in the order a REST search for that taxon alone returns them, from one
 * request however many taxa: a common taxon can't crowd the rest out.
 * Taxa with no matching record are left out.
 * @param filter Extra conditions; its taxa are replaced by `keys`.
 * @throws Error when GBIF can't batch `rank` (see canBatchRank).
 */
export async function firstRecordsByTaxon(
  keys: readonly number[],
  rank: Rank,
  filter: OccurrenceFilter & { license?: readonly string[] },
  options: { perTaxon: number; signal?: AbortSignal },
): Promise<Map<number, TaxonRecords>> {
  const facet = RANK_FACET[rank];
  if (!facet) throw new Error(`GBIF can't batch records of rank ${rank}`);

  const query = `
    query FirstRecords($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        facet { ${facet}(size: ${keys.length}) { key taxon { scientificName } ${recordsSelection(options.perTaxon)} } }
      }
    }`;

  const data = await runQuery<{ occurrenceSearch: { facet: Record<string, RecordsBucket[]> } }>(
    query,
    { predicate: taxaPredicate(keys, filter) },
    { signal: options.signal },
  );

  const buckets = data.occurrenceSearch.facet[facet] ?? [];
  return new Map(buckets.map((bucket) => [Number(bucket.key), toTaxonRecords(bucket, rank)]));
}

/** One of firstRecordsBySearches' searches: the filter its records match, and how many of each taxon's to read. */
export interface RecordsSearch {
  filter: OccurrenceFilter & { license?: readonly string[] };
  perTaxon: number;
}

/**
 * Like firstRecordsByTaxon under several filters, still from one request: each filter is a search
 * of its own in the query. Each taxon also carries its `count` of matching records.
 * @returns One map per search, in the order given.
 * @throws Error when GBIF can't batch `rank` (see canBatchRank).
 */
export async function firstRecordsBySearches(
  keys: readonly number[],
  rank: Rank,
  searches: readonly RecordsSearch[],
  options: { signal?: AbortSignal },
): Promise<Map<number, TaxonRecords>[]> {
  const facet = RANK_FACET[rank];
  if (!facet) throw new Error(`GBIF can't batch records of rank ${rank}`);

  const selections = searches.map(({ perTaxon }, index) => {
    const buckets = `${facet}(size: ${keys.length}) { key count taxon { scientificName } ${recordsSelection(perTaxon)} }`;
    return `search_${index}: occurrenceSearch(predicate: $predicate_${index}) { facet { ${buckets} } }`;
  });
  const declarations = searches.map((_search, index) => `$predicate_${index}: Predicate`).join(', ');
  const data = await runQuery<Record<string, { facet: Record<string, RecordsBucket[]> }>>(
    `query FirstRecords(${declarations}) { ${selections.join(' ')} }`,
    Object.fromEntries(searches.map(({ filter }, index) => [`predicate_${index}`, taxaPredicate(keys, filter)])),
    options,
  );

  return searches.map((_search, index) => {
    const buckets = data[`search_${index}`]?.facet[facet] ?? [];
    return new Map(buckets.map((bucket) => [Number(bucket.key), toTaxonRecords(bucket, rank)]));
  });
}

/** A bucket's records, each given the bucket's species key, and the taxon's name. */
function toTaxonRecords(bucket: RecordsBucket, rank: Rank): TaxonRecords {
  // GraphQL records leave their taxon keys null, but the bucket says whose they are.
  const speciesKey = rank === 'SPECIES' ? Number(bucket.key) : undefined;
  const records = bucket.occurrences.documents.results.map((record) => toOccurrence(record, speciesKey));
  const name = bucket.taxon?.scientificName;
  return { records, ...(name && { name }), ...(bucket.count !== undefined && { count: bucket.count }) };
}

/** A GraphQL record as the REST API's occurrence: nulls left out, and the species key filled in when known. */
function toOccurrence(record: GraphqlRecord, speciesKey: number | undefined): Occurrence {
  const present = Object.entries(record).filter(([, value]) => value !== null);
  const occurrence = Object.fromEntries(present) as unknown as Occurrence;
  return speciesKey === undefined ? occurrence : { ...occurrence, speciesKey };
}

/** Oldest or newest first, as GraphQL spells it. */
export type DateOrder = 'ASC' | 'DESC';

/** GraphQL won't page past this many records (`from` + `size`); REST goes much deeper. */
export const MAX_DATED_RECORDS = 6000;

/** One taxon in a GraphQL record's classification. Keys come as strings. */
interface ClassifiedTaxon {
  key: string;
  name: string;
  rank: Rank;
}

/** A listed record as GraphQL sends it: taxa under `classification`, some text fields as lists. */
type ListedGraphqlRecord = Omit<GraphqlRecord, 'datasetName' | 'recordedBy'> & {
  datasetName?: string[] | null;
  recordedBy?: string[] | null;
  classification?: {
    usage?: ClassifiedTaxon | null;
    acceptedUsage?: Omit<ClassifiedTaxon, 'rank'> | null;
    classification?: ClassifiedTaxon[] | null;
  } | null;
};

/** The ranks whose key and name a record carries flat, as REST's `familyKey` and `family`. */
const HIGHER_RANKS: readonly Rank[] = ['KINGDOM', 'PHYLUM', 'CLASS', 'ORDER', 'FAMILY', 'GENUS', 'SPECIES'];

/** The record fields the cell's record list reads: its row, its details and its place on the map. */
const LISTED_RECORD_FIELDS =
  `${RECORD_FIELDS} datasetName publishingOrgKey basisOfRecord eventDate year recordedBy vernacularName ` +
  'decimalLatitude decimalLongitude coordinateUncertaintyInMeters footprintWKT footprintSRS informationWithheld ' +
  'classification { usage { key name rank } acceptedUsage { key name } classification { key name rank } }';

/**
 * One page of records matching a filter, by date, newest or oldest first: what REST's search can't sort.
 * Pages past MAX_DATED_RECORDS come back empty, as GBIF refuses them.
 * @returns The records as REST's search sends them, and how many match in all.
 */
export async function searchOccurrencesByDate(
  filter: OccurrenceFilter,
  page: { order: DateOrder; limit: number; offset: number },
  signal?: AbortSignal,
): Promise<{ count: number; results: Occurrence[] }> {
  const size = Math.min(page.limit, MAX_DATED_RECORDS - page.offset);
  if (size <= 0) return { count: 0, results: [] };

  const data = await runQuery<{
    occurrenceSearch: { documents: { total: number; results: ListedGraphqlRecord[] } };
  }>(
    `query DatedRecords($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        documents(size: ${size}, from: ${page.offset}, sortBy: eventDate, sortOrder: ${page.order}) {
          total results { ${LISTED_RECORD_FIELDS} }
        }
      }
    }`,
    { predicate: toPredicate(filterToParams(filter)) },
    { signal },
  );

  const { total, results } = data.occurrenceSearch.documents;
  return { count: total, results: results.map(toListedOccurrence) };
}

/** A listed GraphQL record as REST's occurrence: taxa as flat keys and names, lists joined into one line (recorders on "|", as REST sends them). */
function toListedOccurrence(record: ListedGraphqlRecord): Occurrence {
  const { classification, datasetName, recordedBy, ...flat } = record;
  const { usage, acceptedUsage } = classification ?? {};
  const higher = (classification?.classification ?? []).filter((taxon) => HIGHER_RANKS.includes(taxon.rank));
  const higherFields = higher.flatMap((taxon) => {
    const field = taxon.rank.toLowerCase();
    return [
      [`${field}Key`, Number(taxon.key)],
      [field, taxon.name],
    ];
  });

  return {
    ...toOccurrence(flat, undefined),
    ...Object.fromEntries(higherFields),
    ...(usage && { taxonKey: Number(usage.key), scientificName: usage.name, taxonRank: usage.rank }),
    ...(acceptedUsage && { acceptedTaxonKey: Number(acceptedUsage.key), acceptedScientificName: acceptedUsage.name }),
    ...(datasetName?.length && { datasetName: datasetName.join(', ') }),
    ...(recordedBy?.length && { recordedBy: recordedBy.join(' | ') }),
  };
}

/** Most publishers findPublishers returns. */
export const MAX_PUBLISHER_RESULTS = 10;

/** Publishers asked for: room for those whose name matches only inside a word. */
const PUBLISHERS_TO_FILTER = 20;

/** A publisher to offer, with its records under the filter. */
export interface PublisherHit extends OrganizationSuggestion {
  count: number;
}

/** Whether every typed word starts a word of the name ("inat" matches iNaturalist, not Coordinated). */
export function nameMatches(name: string, query: string): boolean {
  const nameWords = normalise(name).split(' ');
  return normalise(query)
    .split(' ')
    .every((typed) => nameWords.some((word) => word.startsWith(typed)));
}

/**
 * Publishers whose name matches what's typed, word by word, most records first, with their
 * records under the filter. Only publishers with records there are listed, so never a
 * sign-up GBIF rejected (it can't publish). An empty query lists the biggest publishers.
 */
export async function findPublishers(
  query: string,
  filter: OccurrenceFilter,
  signal?: AbortSignal,
): Promise<PublisherHit[]> {
  const data = await runQuery<{
    occurrencePublisherSuggest: { key: string; count: number; publisher: { title: string } }[];
  }>(
    `query Publishers($q: String, $predicate: Predicate) {
      occurrencePublisherSuggest(q: $q, size: ${PUBLISHERS_TO_FILTER}, predicate: $predicate) {
        key count publisher { title }
      }
    }`,
    { q: query.trim() || undefined, predicate: toPredicate(filterToParams(filter)) },
    { signal },
  );

  return data.occurrencePublisherSuggest
    .map((hit) => ({ key: hit.key, title: hit.publisher.title, count: hit.count }))
    .filter((hit) => nameMatches(hit.title, query))
    .slice(0, MAX_PUBLISHER_RESULTS);
}

/**
 * Every common name of each taxon, in all languages, from one request however many taxa.
 * GBIF's GraphQL draws on fewer checklists than REST's vernacularNames, so the name
 * `englishName()` picks can differ from a species page's. Taxa GBIF doesn't know are left out.
 */
export async function vernacularNamesByTaxon(
  keys: readonly number[],
  signal?: AbortSignal,
): Promise<Map<number, VernacularName[]>> {
  if (!keys.length) return new Map();

  const lookups = keys.map(
    (key) => `k${key}: taxonInfo(key: "${key}") { vernacularNames { vernacularName language } }`,
  );
  // An unknown key answers null (and a 404 error) beside the others' names, so it doesn't fail the batch.
  const data = await runQuery<Record<string, { vernacularNames?: VernacularName[] | null } | null>>(
    `query VernacularNames { ${lookups.join(' ')} }`,
    {},
    { signal, isComplete: hasData },
  );

  const byTaxon = new Map<number, VernacularName[]>();
  for (const key of keys) {
    const taxon = data[`k${key}`];
    if (taxon) byTaxon.set(key, taxon.vernacularNames ?? []);
  }
  return byTaxon;
}

/** Most recorders findRecorders returns. */
export const MAX_RECORDER_RESULTS = 10;

/** Recorder names asked for: room for co-recorders on the same records, which don't match what's typed. */
const RECORDERS_TO_FILTER = 30;

/** A recorder name as GBIF holds it, with its records under the filter. */
export interface RecorderHit {
  name: string;
  count: number;
}

/**
 * The ways GBIF may hold a typed name. Its name matching is case-sensitive, so
 * the text is tried as typed, in title case and in capitals.
 * shortcut: only word starts are capitalised ("Obrien", not "O'Brien"); add spellings if viewers miss names.
 */
export function recorderSpellings(query: string): string[] {
  const typed = query.trim().replace(/\s+/g, ' ');
  const titleCase = typed.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_match, space: string, letter: string) => {
    return space + letter.toUpperCase();
  });
  return [...new Set([typed, titleCase, typed.toUpperCase()])];
}

/** The filter's predicate, narrowed to recorders whose name starts with any spelling of the query. */
function recorderPredicate(query: string, filter: OccurrenceFilter): Predicate {
  const predicate = toPredicate(filterToParams(filter));
  // GBIF's like reads * and ? as wildcards, so typed ones are dropped.
  const typed = query.replace(/[*?]/g, '').trim();
  if (!typed) return predicate;

  const likes = recorderSpellings(typed).map((spelling): Predicate => {
    return { type: 'like', key: 'recordedBy', value: `${spelling}*` };
  });
  return { ...predicate, predicates: [...predicate.predicates, { type: 'or', predicates: likes }] };
}

/**
 * Recorder names that match what's typed, word by word, most records first, with their
 * records under the filter. An empty query lists the biggest recorders.
 */
export async function findRecorders(
  query: string,
  filter: OccurrenceFilter,
  signal?: AbortSignal,
): Promise<RecorderHit[]> {
  const data = await runQuery<{ occurrenceSearch: { facet: { recordedBy: { key: string; count: number }[] } } }>(
    `query Recorders($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        facet { recordedBy(size: ${RECORDERS_TO_FILTER}) { key count } }
      }
    }`,
    { predicate: recorderPredicate(query, filter) },
    { signal },
  );

  return data.occurrenceSearch.facet.recordedBy
    .map((bucket) => ({ name: bucket.key, count: bucket.count }))
    .filter((hit) => nameMatches(hit.name, query))
    .slice(0, MAX_RECORDER_RESULTS);
}

/**
 * Species fetched for a cell, most recorded first: more than all but continent-sized cells hold. A cell that fills it
 * has its rarest species cut off, which an estimate rests on. GBIF's facets go this far; a full list is about 700 KB.
 */
export const CELL_SPECIES_LIMIT = 50000;
/** Classes counted for a cell's blocks. */
const CELL_CLASS_LIMIT = 50;
/** Bases of record GBIF has (about ten). */
const BASIS_FACET_SIZE = 20;
/** Classes, and species within each, compared in each neighbouring cell. */
const NEIGHBOUR_CLASS_LIMIT = 10;
const NEIGHBOUR_SPECIES_LIMIT = 100;

/** A facet bucket that carries one count. */
interface CountBucket {
  key: string | number;
  count: number;
}

/** A class bucket with its distinct species nested. */
interface ClassSpeciesBucket extends CountBucket {
  occurrences?: {
    cardinality?: { speciesKey?: number | null } | null;
    facet?: { speciesKey?: { count: number }[] | null } | null;
  } | null;
}

/** A class bucket with its most recorded species nested. */
interface ClassTopSpeciesBucket extends CountBucket {
  occurrences?: { facet?: { speciesKey?: CountBucket[] | null } | null } | null;
}

/** A species bucket with the latest year of its records nested. */
interface SpeciesYearBucket extends CountBucket {
  occurrences?: { stats?: { year?: { max?: number | null } | null } | null } | null;
}

/** A taxon's records, by its key. */
export interface KeyedCount {
  key: number;
  records: number;
}

/** A class's records and distinct species. */
export interface ClassCount extends KeyedCount {
  species: number;
  /** Each of its species' records, most first, cut at `CELL_SPECIES_LIMIT`. */
  speciesRecords: number[];
}

/** What the Stats tab shows of one cell. Distinct counts are GBIF's estimates, null where it gave none. */
export interface CellStats {
  records: number;
  speciesCount: number | null;
  recorders: number | null;
  latestYear: number | null;
  /** Every species' records, most first, cut at `CELL_SPECIES_LIMIT`. */
  species: KeyedCount[];
  classes: ClassCount[];
  years: FacetCount[];
  basisOfRecord: FacetCount[];
}

/** A neighbouring cell, for the Stats tab's comparison. */
export interface NeighbourStats {
  records: number;
  speciesCount: number;
  classes: (KeyedCount & { species: KeyedCount[] })[];
}

/** One cell's search as the Stats tab's query answers it. */
interface CellStatsSearch {
  documents: { total: number };
  cardinality?: { speciesKey?: number | null; recordedBy?: number | null } | null;
  stats?: { year?: { max?: number | null } | null } | null;
  facet: {
    speciesKey: CountBucket[] | null;
    classKey: ClassSpeciesBucket[] | null;
    year: CountBucket[] | null;
    basisOfRecord: CountBucket[] | null;
  };
}

/** A neighbouring cell's search as GraphQL answers it. */
interface NeighbourSearch {
  documents: { total: number };
  cardinality?: { speciesKey?: number | null } | null;
  facet: { classKey: ClassTopSpeciesBucket[] | null };
}

/** A bucket as a key and its records. */
function keyedCount(bucket: CountBucket): KeyedCount {
  return { key: Number(bucket.key), records: bucket.count };
}

/** A bucket as REST's facet count. */
function facetCount(bucket: CountBucket): FacetCount {
  return { name: String(bucket.key), count: bucket.count };
}

/**
 * One cell's figures for the Stats tab, in one request: its records, species and recorders (GBIF's estimates of
 * distinct values), the latest year, every species' records, each class's species, records by year and by basis.
 */
export async function cellStats(filter: OccurrenceFilter, options: { signal?: AbortSignal } = {}): Promise<CellStats> {
  const data = await runQuery<{ occurrenceSearch: CellStatsSearch }>(
    `query CellStats($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        documents(size: 0) { total }
        cardinality { speciesKey recordedBy }
        stats { year { max } }
        facet {
          speciesKey(size: ${CELL_SPECIES_LIMIT}) { key count }
          classKey(size: ${CELL_CLASS_LIMIT}) {
            key count occurrences { cardinality { speciesKey } facet { speciesKey(size: ${CELL_SPECIES_LIMIT}) { count } } }
          }
          year(size: ${YEAR_FACET_SIZE}) { key count }
          basisOfRecord(size: ${BASIS_FACET_SIZE}) { key count }
        }
      }
    }`,
    { predicate: toPredicate(filterToParams(filter)) },
    { signal: options.signal },
  );
  const { documents, cardinality, stats, facet } = data.occurrenceSearch;
  return {
    records: documents.total,
    speciesCount: cardinality?.speciesKey ?? null,
    recorders: cardinality?.recordedBy ?? null,
    latestYear: stats?.year?.max ?? null,
    species: (facet.speciesKey ?? []).map(keyedCount),
    classes: (facet.classKey ?? []).map((bucket) => ({
      ...keyedCount(bucket),
      species: bucket.occurrences?.cardinality?.speciesKey ?? 0,
      speciesRecords: (bucket.occurrences?.facet?.speciesKey ?? []).map((species) => species.count),
    })),
    years: (facet.year ?? []).map(facetCount),
    basisOfRecord: (facet.basisOfRecord ?? []).map(facetCount),
  };
}

/** One aliased search of a neighbouring cell: its records, species, and its top classes' top species. */
const NEIGHBOUR_SELECTION =
  'documents(size: 0) { total } cardinality { speciesKey } ' +
  `facet { classKey(size: ${NEIGHBOUR_CLASS_LIMIT}) { key count occurrences { facet { ` +
  `speciesKey(size: ${NEIGHBOUR_SPECIES_LIMIT}) { key count } } } } }`;

/** A neighbouring cell's search as the Stats tab reads it. */
function toNeighbourStats({ documents, cardinality, facet }: NeighbourSearch): NeighbourStats {
  return {
    records: documents.total,
    speciesCount: cardinality?.speciesKey ?? 0,
    classes: (facet.classKey ?? []).map((bucket) => ({
      ...keyedCount(bucket),
      species: (bucket.occurrences?.facet?.speciesKey ?? []).map(keyedCount),
    })),
  };
}

/** One search per filter, aliased into a single request, each selecting the same fields. */
async function aliasedSearches<Search>(
  filters: readonly OccurrenceFilter[],
  selection: string,
  signal: AbortSignal | undefined,
): Promise<Search[]> {
  if (!filters.length) return [];
  const names = filters.map((_unused, index) => `cell${index}`);
  const declarations = names.map((name) => `$${name}: Predicate`).join(', ');
  const searches = names.map((name) => `${name}: occurrenceSearch(predicate: $${name}) { ${selection} }`);
  const variables = Object.fromEntries(
    filters.map((filter, index) => [names[index], toPredicate(filterToParams(filter))]),
  );
  const data = await runQuery<Record<string, Search>>(
    `query Cells(${declarations}) { ${searches.join(' ')} }`,
    variables,
    {
      signal,
    },
  );
  return names.map((name) => data[name]!);
}

/** The cells around one, in one request: an aliased search per filter. */
export async function neighbourStats(
  filters: readonly OccurrenceFilter[],
  options: { signal?: AbortSignal } = {},
): Promise<NeighbourStats[]> {
  const searches = await aliasedSearches<NeighbourSearch>(filters, NEIGHBOUR_SELECTION, options.signal);
  return searches.map(toNeighbourStats);
}

/** A cell's records and distinct species, GBIF's estimate of the latter. */
export interface CellSpeciesCount {
  records: number;
  speciesCount: number;
}

/** Cells per request: queries go in the URL, and each cell's outline adds to it, so a few dozen would be too long. */
const COUNTED_CELLS_PER_REQUEST = 6;

/** Records and species for many cells, with nothing else, a few cells per request, so dozens stay cheap. */
export async function cellSpeciesCounts(
  filters: readonly OccurrenceFilter[],
  options: { signal?: AbortSignal } = {},
): Promise<CellSpeciesCount[]> {
  const batches = Array.from({ length: Math.ceil(filters.length / COUNTED_CELLS_PER_REQUEST) }, (_unused, index) =>
    filters.slice(index * COUNTED_CELLS_PER_REQUEST, (index + 1) * COUNTED_CELLS_PER_REQUEST),
  );
  const answers = await Promise.all(
    batches.map((batch) =>
      aliasedSearches<Pick<NeighbourSearch, 'documents' | 'cardinality'>>(
        batch,
        'documents(size: 0) { total } cardinality { speciesKey }',
        options.signal,
      ),
    ),
  );
  return answers.flat().map(({ documents, cardinality }) => ({
    records: documents.total,
    speciesCount: cardinality?.speciesKey ?? 0,
  }));
}

/** The keys of every species with a record under a filter. */
export async function speciesKeys(
  filter: OccurrenceFilter,
  options: { signal?: AbortSignal } = {},
): Promise<Set<number>> {
  const data = await runQuery<{ occurrenceSearch: { facet: { speciesKey: CountBucket[] | null } } }>(
    `query SpeciesKeys($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        facet { speciesKey(size: ${CELL_SPECIES_LIMIT}) { key count } }
      }
    }`,
    { predicate: toPredicate(filterToParams(filter)) },
    { signal: options.signal },
  );
  return new Set((data.occurrenceSearch.facet.speciesKey ?? []).map((bucket) => Number(bucket.key)));
}

/** The latest year each species was recorded under a filter, null for a species with no dated record. */
export async function lastRecordYears(
  filter: OccurrenceFilter,
  keys: readonly number[],
  options: { signal?: AbortSignal } = {},
): Promise<Map<number, number | null>> {
  if (!keys.length) return new Map();
  const data = await runQuery<{ occurrenceSearch: { facet: { speciesKey: SpeciesYearBucket[] | null } } }>(
    `query LastYears($predicate: Predicate) {
      occurrenceSearch(predicate: $predicate) {
        facet { speciesKey(size: ${keys.length}) { key count occurrences { stats { year { max } } } } }
      }
    }`,
    { predicate: toPredicate(filterToParams({ ...filter, taxonKey: undefined, taxonKeys: keys })) },
    { signal: options.signal },
  );
  return new Map(
    (data.occurrenceSearch.facet.speciesKey ?? []).map((bucket) => [
      Number(bucket.key),
      bucket.occurrences?.stats?.year?.max ?? null,
    ]),
  );
}
