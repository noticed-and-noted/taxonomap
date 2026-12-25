/**
 * A small, fixed stand-in for GBIF, iNaturalist, the basemaps and the
 * geocoder, so the journeys never touch the network. `answer` maps a request
 * URL to a response; the offline build (fake/server.ts) and the browser
 * (fixtures.ts) share it, so baked data and live answers always agree.
 *
 * The world: two kingdoms, a handful of classes, orders, families and
 * genera, and six species, each with a record count spread evenly over
 * 1900–2025, every month, two countries and two datasets. Records sit in
 * London, so every circle and cell anywhere holds the same species.
 */
import { fromVectorTileJs } from '@maplibre/vt-pbf';

export const FAKE_PORT = 4399;
export const FAKE_BASE = `http://127.0.0.1:${FAKE_PORT}`;

type Rank = 'KINGDOM' | 'PHYLUM' | 'CLASS' | 'ORDER' | 'FAMILY' | 'GENUS' | 'SPECIES';
interface Taxon {
  key: number;
  rank: Rank;
  name: string;
  common: string;
  parent?: number;
  /** Records (species only; higher taxa sum their species). */
  records?: number;
}

const TAXA: Taxon[] = [
  { key: 1, rank: 'KINGDOM', name: 'Animalia', common: 'Animals' },
  { key: 6, rank: 'KINGDOM', name: 'Plantae', common: 'Plants' },
  { key: 44, rank: 'PHYLUM', name: 'Chordata', common: 'Chordates', parent: 1 },
  { key: 7707728, rank: 'PHYLUM', name: 'Tracheophyta', common: 'Vascular plants', parent: 6 },
  { key: 212, rank: 'CLASS', name: 'Aves', common: 'Birds', parent: 44 },
  { key: 359, rank: 'CLASS', name: 'Mammalia', common: 'Mammals', parent: 44 },
  { key: 220, rank: 'CLASS', name: 'Magnoliopsida', common: 'Dicots', parent: 7707728 },
  { key: 729, rank: 'ORDER', name: 'Passeriformes', common: 'Perching Birds', parent: 212 },
  { key: 732, rank: 'ORDER', name: 'Carnivora', common: 'Carnivores', parent: 359 },
  { key: 1354, rank: 'ORDER', name: 'Fagales', common: 'Beech order', parent: 220 },
  { key: 5235, rank: 'FAMILY', name: 'Corvidae', common: 'Crows', parent: 729 },
  { key: 5290, rank: 'FAMILY', name: 'Turdidae', common: 'Thrushes', parent: 729 },
  { key: 9322, rank: 'FAMILY', name: 'Muscicapidae', common: 'Old World flycatchers', parent: 729 },
  { key: 9701, rank: 'FAMILY', name: 'Canidae', common: 'Dogs', parent: 732 },
  { key: 4689, rank: 'FAMILY', name: 'Fagaceae', common: 'Beech family', parent: 1354 },
  { key: 2482468, rank: 'GENUS', name: 'Corvus', common: 'Crows', parent: 5235 },
  { key: 2490714, rank: 'GENUS', name: 'Turdus', common: 'Thrushes', parent: 5290 },
  { key: 2492460, rank: 'GENUS', name: 'Erithacus', common: 'Robins', parent: 9322 },
  { key: 5219142, rank: 'GENUS', name: 'Vulpes', common: 'Foxes', parent: 9701 },
  { key: 2877951, rank: 'GENUS', name: 'Quercus', common: 'Oaks', parent: 4689 },
  // The blackbird out-records the robin, so a one-page build pre-renders it and the robin has none.
  {
    key: 2490719,
    rank: 'SPECIES',
    name: 'Turdus merula',
    common: 'Common Blackbird',
    parent: 2490714,
    records: 9_000_000,
  },
  {
    key: 2492462,
    rank: 'SPECIES',
    name: 'Erithacus rubecula',
    common: 'European Robin',
    parent: 2492460,
    records: 8_000_000,
  },
  {
    key: 2490680,
    rank: 'SPECIES',
    name: 'Turdus philomelos',
    common: 'Song Thrush',
    parent: 2490714,
    records: 4_000_000,
  },
  { key: 2482492, rank: 'SPECIES', name: 'Corvus corone', common: 'Carrion Crow', parent: 2482468, records: 3_000_000 },
  { key: 5219243, rank: 'SPECIES', name: 'Vulpes vulpes', common: 'Red Fox', parent: 5219142, records: 900_000 },
  {
    key: 2878688,
    rank: 'SPECIES',
    name: 'Quercus robur',
    common: 'Pedunculate Oak',
    parent: 2877951,
    records: 1_500_000,
  },
];

const byKey = new Map(TAXA.map((taxon) => [taxon.key, taxon]));
const RANK_FIELD: Record<Rank, string> = {
  KINGDOM: 'kingdom',
  PHYLUM: 'phylum',
  CLASS: 'class',
  ORDER: 'order',
  FAMILY: 'family',
  GENUS: 'genus',
  SPECIES: 'species',
};

function ancestors(taxon: Taxon): Taxon[] {
  const out: Taxon[] = [];
  for (
    let ancestor = taxon.parent && byKey.get(taxon.parent);
    ancestor;
    ancestor = ancestor.parent ? byKey.get(ancestor.parent) : undefined
  )
    out.unshift(ancestor);
  return out;
}
const isUnder = (taxon: Taxon, key: number) =>
  taxon.key === key || ancestors(taxon).some((ancestor) => ancestor.key === key);
const SPECIES = TAXA.filter((taxon) => taxon.rank === 'SPECIES');
const recordsOf = (taxon: Taxon) =>
  SPECIES.filter((species) => isUnder(species, taxon.key)).reduce((total, species) => total + species.records!, 0);

/** A GBIF name usage, with its higher keys and names. */
function usage(taxon: Taxon) {
  const higher: Record<string, string | number> = {};
  for (const ancestor of [...ancestors(taxon), taxon]) {
    higher[`${RANK_FIELD[ancestor.rank]}Key`] = ancestor.key;
    higher[RANK_FIELD[ancestor.rank]] = ancestor.name;
  }
  return {
    key: taxon.key,
    scientificName: taxon.rank === 'SPECIES' ? `${taxon.name} (Linnaeus, 1758)` : taxon.name,
    canonicalName: taxon.name,
    rank: taxon.rank,
    taxonomicStatus: 'ACCEPTED',
    vernacularName: taxon.common,
    vernacularNames: [{ vernacularName: taxon.common, language: 'eng' }],
    ...(taxon.parent && { parentKey: taxon.parent }),
    ...higher,
  };
}

const YEARS = Array.from({ length: 126 }, (_unused, index) => 1900 + index);
const DATASETS = [
  { key: 'b1047888-ae52-4179-9dd5-5448ea342a24', title: 'Garden bird survey' },
  { key: '50c9509d-22c7-4a22-a47d-8c48425ef4a7', title: 'iNaturalist research-grade observations' },
];

/** How every species' records divide among the values of the other facets. */
const SPLITS: Record<string, [string | number, number][]> = {
  year: YEARS.map((year) => [year, 1 / YEARS.length]),
  month: Array.from({ length: 12 }, (_unused, index) => [index + 1, 1 / 12]),
  country: [
    ['GB', 0.6],
    ['FR', 0.4],
  ],
  datasetKey: [
    [DATASETS[0]!.key, 0.7],
    [DATASETS[1]!.key, 0.3],
  ],
  basisOfRecord: [['HUMAN_OBSERVATION', 1]],
  continent: [['EUROPE', 1]],
  recordedBy: [
    ['A. Birder', 0.8],
    ['A. Recordist', 0.2],
  ],
};

/** How records divide by a facet's values. A search of some years has records in those years alone. */
function splitsFor(field: string, params: URLSearchParams): [string | number, number][] {
  const range = params.get('year');
  if (field !== 'year' || !range) return SPLITS[field] ?? [];
  const [fromYear, toYear = fromYear] = range.split(',').map(Number);
  const kept = YEARS.filter((year) => year >= fromYear! && year <= toYear!);
  return kept.map((year) => [year, 1 / kept.length]);
}

/** The one threatened species, the song thrush; the rest are of least concern. */
const THREATENED_KEY = 2490680;

/** The species a search's filters select. */
function speciesFor(params: URLSearchParams): Taxon[] {
  const taxa = params.getAll('taxonKey').map(Number);
  const species = params.getAll('speciesKey').map(Number);
  const classKey = params.get('classKey');
  const categories = params.getAll('iucnRedListCategory');
  return SPECIES.filter(
    (candidate) =>
      (!categories.length || categories.includes(candidate.key === THREATENED_KEY ? 'VU' : 'LC')) &&
      (!taxa.length || taxa.some((key) => isUnder(candidate, key))) &&
      (!species.length || species.includes(candidate.key)) &&
      (!classKey || isUnder(candidate, Number(classKey))),
  );
}

/** The share of each species' records that a search's filters keep. */
function shareFor(params: URLSearchParams): number {
  let share = 1;
  const months = params.getAll('month');
  if (months.length) share *= months.length / 12;
  const year = params.get('year');
  if (year) {
    const [fromYear, toYear = fromYear] = year.split(',').map(Number);
    share *=
      YEARS.filter((candidateYear) => candidateYear >= fromYear! && candidateYear <= toYear!).length / YEARS.length;
  }
  if (params.get('geometry')) share *= 0.0001;
  if (params.get('eventDate')) share *= 0.00001;
  return share;
}

function facet(field: string, counts: Map<string, number>, limit: number, offset: number) {
  const rows = [...counts].filter(([, count]) => count > 0).sort((left, right) => right[1] - left[1]);
  return {
    field: field.replace(/[A-Z]/g, (capital) => `_${capital}`).toUpperCase(),
    counts: rows.slice(offset, offset + limit).map(([name, count]) => ({ name, count })),
  };
}

const RECORD_KEY_BASE = 4_000_000_000;
const RECORD_KEY_STRIDE = 10;

function occurrenceSearch(params: URLSearchParams) {
  const species = speciesFor(params);
  const share = shareFor(params);
  const scaledRecords = (taxon: Taxon) => Math.max(1, Math.round(taxon.records! * share));
  const count = species.reduce((sum, taxon) => sum + scaledRecords(taxon), 0);
  const limit = Number(params.get('limit') ?? 20);
  const facetLimit = Number(params.get('facetLimit') ?? 10);
  const offset = Number(params.get('facetOffset') ?? 0);
  const facets = params.getAll('facet').map((field) => {
    const counts = new Map<string, number>();
    const add = (key: string | number, amount: number) =>
      counts.set(String(key), (counts.get(String(key)) ?? 0) + amount);
    const rank = Object.entries(RANK_FIELD).find(([, fieldName]) => `${fieldName}Key` === field)?.[0] as
      Rank | undefined;
    for (const taxon of species) {
      if (rank) add([...ancestors(taxon), taxon].find((ancestor) => ancestor.rank === rank)!.key, scaledRecords(taxon));
      else for (const [key, part] of splitsFor(field, params)) add(key, scaledRecords(taxon) * part);
    }
    for (const [key, rawCount] of counts) counts.set(key, Math.round(rawCount));
    return facet(field, counts, Number(params.get(`${field}.facetLimit`) ?? facetLimit), offset);
  });
  const recordOffset = Number(params.get('offset') ?? 0);
  const results = Array.from({ length: Math.min(limit, species.length * 3) }, (_unused, position) => {
    const index = recordOffset + position;
    return fakeRecord(species[index % species.length]!, index, Math.floor(index / species.length));
  });
  return { offset: 0, limit, endOfRecords: results.length < limit, count, results, facets };
}

/** A fake record of `taxon`: the `index`th in a search's list, keyed by taxon and `round` (see recordFromKey). */
function fakeRecord(taxon: Taxon, index: number, round: number) {
  const day = new Date(Date.now() - (index + 1) * 86_400_000).toISOString().slice(0, 10);
  return {
    key: RECORD_KEY_BASE + taxon.key * RECORD_KEY_STRIDE + round,
    datasetKey: DATASETS[0]!.key,
    publishingOrgKey: 'garden-bird-club',
    publisher: 'Garden Bird Club',
    license: 'http://creativecommons.org/licenses/by/4.0/legalcode',
    ...Object.fromEntries(
      Object.entries(usage(taxon)).filter(([key]) =>
        /Key$|^(kingdom|phylum|class|order|family|genus|species)$/.test(key),
      ),
    ),
    taxonKey: taxon.key,
    species: taxon.name,
    scientificName: `${taxon.name} (Linnaeus, 1758)`,
    basisOfRecord: 'HUMAN_OBSERVATION',
    decimalLatitude: 51.5,
    decimalLongitude: -0.12,
    eventDate: day,
    year: Number(day.slice(0, 4)),
    month: Number(day.slice(5, 7)),
    country: 'United Kingdom of Great Britain and Northern Ireland',
    countryCode: 'GB',
    recordedBy: 'A. Birder',
    media: [
      { type: 'StillImage', identifier: `https://photos.example/${taxon.key}/${index}.jpg`, creator: 'A. Birder' },
      {
        type: 'Sound',
        format: 'audio/vnd.wave',
        identifier: `https://sounds.example/${taxon.key}/${index}.wav`,
        creator: 'A. Recordist',
      },
    ],
  };
}

/** The fake record a key names, as `/v1/occurrence/{key}` returns it; undefined for keys no search lists. */
function recordFromKey(key: number) {
  const taxon = byKey.get(Math.floor((key - RECORD_KEY_BASE) / RECORD_KEY_STRIDE));
  if (!taxon) return undefined;
  const round = (key - RECORD_KEY_BASE) % RECORD_KEY_STRIDE;
  return fakeRecord(taxon, round, round);
}

export interface PredicatePart {
  type: string;
  key?: string;
  value?: string;
  values?: string[];
  geometry?: string;
  predicates?: PredicatePart[];
}

/** REST query parameters for a GraphQL predicate (the reverse of the app's toPredicate). */
export function predicateParams(predicate: PredicatePart, params = new URLSearchParams()): URLSearchParams {
  if (predicate.type === 'within') params.append('geometry', predicate.geometry!);
  else if (predicate.type === 'equals') params.set(predicate.key!, predicate.value!);
  else if (predicate.type === 'in') for (const value of predicate.values!) params.append(predicate.key!, value);
  for (const part of predicate.predicates ?? []) predicateParams(part, params);
  return params;
}

/** GraphQL spells the country facet differently. */
const REST_FACET: Record<string, string> = { countryCode: 'country' };

/** A facet value's name, as GraphQL attaches it: the taxon's, or the dataset's title. */
function facetLabel(field: string, key: string) {
  if (field === 'datasetKey') return { dataset: { title: DATASETS.find((dataset) => dataset.key === key)?.title } };
  const taxon = field.endsWith('Key') ? byKey.get(Number(key)) : undefined;
  return taxon ? { taxon: { scientificName: taxon.name } } : {};
}

/**
 * GBIF's GraphQL API, answered by the REST fake: facet counts with names
 * (namedOccurrenceFacets), a taxon facet with each value's first records
 * (firstRecordsByTaxon), or each country's or species'
 * records by year (countryYearCounts, speciesYearCounts).
 */
/** Publishing organisations, biggest first, for the How filter's publisher search. */
const PUBLISHERS = [
  { key: '28eb1a3f-1c15-4a95-931a-4af90ecb574d', title: 'iNaturalist.org', count: 9000 },
  { key: '0a7a9a6b-6c1d-4c3e-8f3a-1b2c3d4e5f60', title: 'Garden Bird Club', count: 600 },
  { key: '5b6c7d8e-9f01-4a2b-8c3d-4e5f60718293', title: 'Garden Moth Survey', count: 40 },
];

function graphql(params: URLSearchParams) {
  const query = params.get('query') ?? '';
  const variables = JSON.parse(params.get('variables') ?? '{}') as Record<string, PredicatePart>;
  if (query.includes('occurrencePublisherSuggest')) {
    const typed = String((variables as Record<string, unknown>)['q'] ?? '').toLowerCase();
    const found = PUBLISHERS.filter((publisher) => publisher.title.toLowerCase().includes(typed));
    return {
      data: {
        occurrencePublisherSuggest: found.map(({ key, count, title }) => ({ key, count, publisher: { title } })),
      },
    };
  }
  // A query of several filters has one aliased search each, with a predicate of its own.
  const ranked = [
    ...query.matchAll(/(\w+): occurrenceSearch\(predicate: \$(\w+)\)([^]*?)(?=\w+: occurrenceSearch\(|$)/g),
  ];
  // Not an occurrence search (many taxa's common names): rows fall back to what they have.
  if (!ranked.length && !variables['predicate']) return { data: {} };
  if (!ranked.length) return { data: { occurrenceSearch: search(query, variables['predicate']!) } };
  return { data: Object.fromEntries(ranked.map(([, alias, name, body]) => [alias, search(body!, variables[name!]!)])) };
}

/** One occurrenceSearch of a GraphQL query: `query` is its selection, `predicate` its filter. */
function search(query: string, predicate: PredicatePart) {
  const search = predicateParams(predicate);
  const fields = [...query.matchAll(/(\w+)\(size: (\d+)\) \{ key/g)].map(([, field, size]) => ({
    field: field!,
    size: Number(size),
  }));
  const perTaxon = /documents\(size: (\d+)\) \{ results/.exec(query)?.[1];
  // A facet nested in each bucket (countryYearCounts and yearFigures: each one's records by year or month).
  const nested = /occurrences \{ (?:cardinality \{ speciesKey \} )?facet \{ (\w+)\(size: (\d+)\)/.exec(query);
  const facet: Record<string, unknown[]> = {};
  for (const { field, size } of fields) {
    const rest = REST_FACET[field] ?? field;
    const facetSearch = new URLSearchParams(search);
    facetSearch.set('facet', rest);
    facetSearch.set(`${rest}.facetLimit`, String(size));
    const counts = occurrenceSearch(facetSearch).facets[0]?.counts ?? [];
    facet[field] = counts.map(({ name, count }) => {
      const bucket = { key: name, count, ...facetLabel(field, name) };
      if (nested && field !== nested[1]) return { ...bucket, occurrences: nestedFacet(search, rest, name, nested) };
      if (!perTaxon) return bucket;
      const recordSearch = new URLSearchParams(search);
      recordSearch.set('taxonKey', name);
      recordSearch.set('limit', perTaxon);
      return { ...bucket, occurrences: { documents: { results: occurrenceSearch(recordSearch).results } } };
    });
  }
  const cardinality = { speciesKey: speciesFor(search).length };
  return { documents: { total: occurrenceSearch(search).count, ...datedRecords(query, search) }, facet, cardinality };
}

/** One bucket's nested facet: the search narrowed to the bucket's value, faceted by the nested field. */
function nestedFacet(search: URLSearchParams, field: string, value: string, [, nestedField, size]: RegExpExecArray) {
  const bucketSearch = new URLSearchParams(search);
  bucketSearch.set(field, value);
  bucketSearch.set('facet', nestedField!);
  bucketSearch.set(`${nestedField}.facetLimit`, size!);
  const counts = occurrenceSearch(bucketSearch).facets[0]?.counts ?? [];
  return {
    cardinality: { speciesKey: speciesFor(bucketSearch).length },
    facet: { [nestedField!]: counts.map(({ name, count }) => ({ key: Number(name), count })) },
  };
}

/** The ranks a fake record carries flat, as GraphQL lists them under `classification`. */
const CLASSIFIED_RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'];

/** A search's page of records by date (searchOccurrencesByDate), in GraphQL's shape; none for other searches. */
function datedRecords(query: string, search: URLSearchParams) {
  const page = /documents\(size: (\d+), from: (\d+), sortBy: eventDate, sortOrder: (ASC|DESC)\)/.exec(query);
  if (!page) return {};
  const [, size, from, order] = page;
  const recordSearch = new URLSearchParams(search);
  recordSearch.set('limit', size!);
  recordSearch.set('offset', from!);
  // The REST fake lists records newest first.
  const newestFirst = occurrenceSearch(recordSearch).results;
  const ordered = order === 'DESC' ? newestFirst : [...newestFirst].reverse();
  return { results: ordered.map(toGraphqlRecord) };
}

/** A fake REST record as GraphQL sends it: taxa under `classification`, recorders as a list. */
function toGraphqlRecord(record: ReturnType<typeof occurrenceSearch>['results'][number]) {
  const fields = record as unknown as Record<string, unknown>;
  const classification = CLASSIFIED_RANKS.filter((rank) => fields[`${rank}Key`] !== undefined).map((rank) => ({
    key: String(fields[`${rank}Key`]),
    name: String(fields[rank]),
    rank: rank.toUpperCase(),
  }));
  const usage = { key: String(record.taxonKey), name: record.scientificName, rank: 'SPECIES' };
  return {
    ...record,
    recordedBy: [record.recordedBy],
    classification: { usage, acceptedUsage: usage, classification },
  };
}

function speciesSearch(params: URLSearchParams) {
  const limit = Number(params.get('limit') ?? 20);
  if (params.get('facet') === 'higherTaxonKey') {
    const under = params.get('highertaxonKey');
    const counts = new Map<string, number>();
    for (const taxon of TAXA) {
      if (taxon.rank === 'SPECIES' || (under && !isUnder(taxon, Number(under)) && taxon.key !== Number(under)))
        continue;
      counts.set(String(taxon.key), SPECIES.filter((species) => isUnder(species, taxon.key)).length);
    }
    return {
      offset: 0,
      limit: 0,
      endOfRecords: true,
      count: 0,
      results: [],
      facets: [facet('higherTaxonKey', counts, 9999, 0)],
    };
  }
  let found = TAXA;
  const rank = params.get('rank');
  if (rank) found = found.filter((taxon) => taxon.rank === rank);
  const under = Number(params.get('highertaxonKey'));
  if (under) found = found.filter((taxon) => taxon.key !== under && isUnder(taxon, under));
  const text = params.get('q')?.toLowerCase();
  if (text)
    found = found.filter(
      (taxon) => taxon.common.toLowerCase().includes(text) || taxon.name.toLowerCase().includes(text),
    );
  const offset = Number(params.get('offset') ?? 0);
  const page = found.slice(offset, offset + limit);
  return { offset, limit, endOfRecords: offset + limit >= found.length, count: found.length, results: page.map(usage) };
}

/* ---------- Tiles, images and sounds ---------- */

/** A 1 × 1 transparent PNG: every raster tile and photo. */
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (character) => character.charCodeAt(0),
);

const WAV_SAMPLE_RATE = 8000;
const WAV_SECONDS = 3;
const WAV_DATA_BYTES = WAV_SAMPLE_RATE * WAV_SECONDS;
const WAV_HEADER_BYTES = 44;
const SILENCE = 128;

/** A few seconds of silent 8-bit mono WAV: every record's sound, long enough to pause and drag. */
const WAV = (() => {
  const bytes = new Uint8Array(WAV_HEADER_BYTES + WAV_DATA_BYTES).fill(SILENCE);
  const header = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) =>
    [...text].forEach((character, index) => header.setUint8(offset + index, character.charCodeAt(0)));
  writeText(0, 'RIFF');
  header.setUint32(4, bytes.length - 8, true);
  writeText(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, WAV_SAMPLE_RATE, true);
  header.setUint32(28, WAV_SAMPLE_RATE, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  writeText(36, 'data');
  header.setUint32(40, WAV_DATA_BYTES, true);
  return bytes;
})();

/**
 * A density tile of hexes (about 28 across, as GBIF's are), each with
 * records, over Britain only: every journey looks there, and a sparse world
 * keeps MapLibre's software-rendered frames cheap.
 */
function hexTile(zoom: number, tileX: number, tileY: number): Uint8Array {
  const EXTENT = 4096;
  const radius = EXTENT / 28 / 1.5;
  const hexHeight = Math.sqrt(3) * radius;
  const tileCount = 2 ** zoom;
  const lngOf = (px: number) => ((tileX + px / EXTENT) / tileCount) * 360 - 180;
  const latOf = (py: number) =>
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * (tileY + py / EXTENT)) / tileCount))) * 180) / Math.PI;
  const features: {
    id: number;
    type: 3;
    extent: number;
    properties: { total: number };
    loadGeometry: () => { x: number; y: number }[][];
  }[] = [];
  for (let column = 0; column * 1.5 * radius <= EXTENT + radius; column++) {
    for (let row = 0; row * hexHeight <= EXTENT + hexHeight; row++) {
      const centreX = column * 1.5 * radius;
      const centreY = row * hexHeight + (column % 2 ? hexHeight / 2 : 0);
      const [lng, lat] = [lngOf(centreX), latOf(centreY)];
      if (lng < -12 || lng > 4 || lat < 48 || lat > 62) continue;
      const ring = [0, 60, 120, 180, 240, 300, 0].map((angle) => ({
        x: Math.round(centreX + radius * Math.cos((angle * Math.PI) / 180)),
        y: Math.round(centreY + radius * Math.sin((angle * Math.PI) / 180)),
      }));
      const total = 2 * (40 + ((column * 7 + row * 13) % 400));
      features.push({
        id: features.length + 1,
        type: 3 as const,
        extent: EXTENT,
        properties: { total },
        loadGeometry: () => [ring],
      });
    }
  }
  return fromVectorTileJs({
    layers: {
      occurrence: {
        version: 2,
        name: 'occurrence',
        extent: EXTENT,
        length: features.length,
        feature: (index) => features[index]! as never,
      },
    },
  });
}
const tiles = new Map<string, Uint8Array>();

/* ---------- Routing ---------- */

export interface FakeResponse {
  status: number;
  contentType: string;
  body: string | Uint8Array;
}

const json = (body: unknown, status = 200): FakeResponse => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});
const MERULA_ENTRY = '== Latin ==\n\n=== Noun ===\nmerula f\n\nblackbird';

const png = (): FakeResponse => ({ status: 200, contentType: 'image/png', body: PNG });
const missing = (): FakeResponse => json({ message: 'not found' }, 404);

/**
 * The answer to a request, or undefined for a URL nothing here serves.
 * Paths are matched whatever the host: the build points the GBIF bases and
 * basemaps at the fake server, and the browser's hard-coded hosts
 * (api.inaturalist.org, www.wikidata.org, en.wiktionary.org, tile.gbif.org) are routed here too.
 */
export function answer(url: URL): FakeResponse | undefined {
  const path = url.pathname;
  const params = url.searchParams;
  if (url.hostname === 'api.inaturalist.org' || path.startsWith('/inat/'))
    return json({ total_results: 0, results: [] });
  // No Wikidata item for any key, so species pages show no Wikipedia intro.
  if (url.hostname === 'www.wikidata.org') return json({ query: { search: [] } });
  // Wiktionary knows only "merula", so the blackbird's page means "blackbird" and no other page has meanings.
  if (url.hostname === 'en.wiktionary.org')
    return json({ query: { pages: params.get('titles') === 'merula' ? [{ extract: MERULA_ENTRY }] : [] } });
  if (url.hostname === 'tile.gbif.org' || url.hostname === 'photos.example') return png();
  if (url.hostname === 'sounds.example') return { status: 200, contentType: 'audio/wav', body: WAV };
  if (path === '/geocode')
    return json(
      params.get('q')?.toLowerCase().startsWith('london')
        ? [
            {
              display_name: 'London, Greater London, England, United Kingdom',
              name: 'London',
              lat: '51.5073',
              lon: '-0.1277',
              boundingbox: ['51.28', '51.69', '-0.51', '0.33'],
            },
          ]
        : [],
    );
  // The glyphs the map's own labels (Areas' names) are drawn with: an empty set, so none are.
  if (url.hostname === 'tiles.openfreemap.org' && path.startsWith('/fonts/')) {
    return { status: 200, contentType: 'application/x-protobuf', body: new Uint8Array() };
  }
  // Basemaps: no vector style, so the map draws its plain fallback; raster tiles are blank.
  if (path.startsWith('/basemap/')) return path.endsWith('.json') ? missing() : png();

  if (path === '/v1/occurrence/search') return json(occurrenceSearch(params));
  let match = /^\/v1\/occurrence\/(\d+)$/.exec(path);
  if (match) {
    const record = recordFromKey(Number(match[1]));
    return record ? json(record) : missing();
  }
  if (path === '/graphql') return json(graphql(params));
  if (path === '/v1/species/search') return json(speciesSearch(params));
  if (path === '/v1/species/suggest') {
    const text = (params.get('q') ?? '').toLowerCase();
    return json(
      TAXA.filter((taxon) => taxon.name.toLowerCase().startsWith(text))
        .slice(0, Number(params.get('limit') ?? 8))
        .map(usage),
    );
  }
  match = /^\/v1\/species\/(\d+)(?:\/(\w+))?$/.exec(path);
  if (match) {
    const taxon = byKey.get(Number(match[1]));
    if (!taxon) return missing();
    const page = (results: unknown[]) => json({ offset: 0, limit: results.length, endOfRecords: true, results });
    switch (match[2]) {
      case undefined:
        return json(usage(taxon));
      case 'vernacularNames':
        return page([{ vernacularName: taxon.common, language: 'eng' }]);
      case 'synonyms':
        return page([]);
      case 'children':
        return page(TAXA.filter((child) => child.parent === taxon.key).map(usage));
      case 'parents':
        return json(ancestors(taxon).map(usage));
      case 'iucnRedListCategory':
        return json({ code: 'LC', iucnTaxonID: `${taxon.key}_1` });
      default:
        return missing();
    }
  }
  match = /^\/v1\/(dataset|organization)\/([\w-]+)$/.exec(path);
  if (match) {
    const known = [...DATASETS, ...PUBLISHERS].find((entry) => entry.key === match![2]);
    return json({ key: match[2], title: known?.title ?? 'Garden Bird Club' });
  }
  if (path === '/v2/map/occurrence/density/capabilities.json') {
    const total = speciesFor(params).reduce((running, species) => running + species.records!, 0);
    return json({ minLat: 49, maxLat: 59, minLng: -8, maxLng: 2, total });
  }
  match = /^\/v2\/map\/occurrence\/(?:density|adhoc)\/(\d+)\/(\d+)\/(\d+)\.mvt$/.exec(path);
  if (match) {
    if (!tiles.has(path)) tiles.set(path, hexTile(Number(match[1]), Number(match[2]), Number(match[3])));
    return { status: 200, contentType: 'application/x-protobuf', body: tiles.get(path)! };
  }
  if (/^\/v2\/map\/occurrence\/(density|adhoc)\/\d+\/\d+\/\d+@\dx\.png$/.test(path)) return png();
  if (path.startsWith('/v1/image/')) return png();
  return undefined;
}

/** Counts the fake holds, for journeys that check figures. */
export const WORLD = { recordsOf: (key: number) => recordsOf(byKey.get(key)!) };
