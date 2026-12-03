/**
 * Spread: where and when a species was first recorded. GBIF's tiles hold one total per cell with no years, so the
 * spread is built from one whole-world tile per year (plus one for every year before the range): a cell's first year
 * is the year its running total reaches `MIN_RECORDS`. Each country's records over all years come from one GraphQL
 * request.
 */
import pLimit from 'p-limit';
import {
  $gbifStale,
  countRequest,
  countryYearCounts,
  isEmptyTile,
  worldTileUrl,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { MIN_YEAR } from '~/lib/dates';
import { LruCache } from '~/lib/gbif/lru';
import { perMillion, shareOf } from './effort';
import { decodeOffThread } from '~/lib/map/hexDecoder';
import { HEX_PER_TILE, mergeHexes, type Hex } from '~/lib/map/occGrid';

/**
 * A cell counts from the year it has this many records, so one stray record doesn't mark an arrival, until the viewer
 * picks another minimum in Analyse's settings.
 */
export const MIN_RECORDS = 2;
/**
 * Hex cells across the world tile: about 100 km wide at the equator. Finer cells cost only a bigger tile (about
 * 150 KB a year), not more requests. GBIF's adhoc tiles (citizen science alone, say) stop at about 100 across, so
 * there the cells stay coarser.
 */
const WORLD_HEX_PER_TILE = 400;
/** The map grid level whose cells match the world tile's in size, for the heat map's colour bins. */
export const SPREAD_GRID_LEVEL = Math.log2(WORLD_HEX_PER_TILE / HEX_PER_TILE);
/** Requests in flight at once. */
const CONCURRENCY = 6;
/** World tiles kept: a species' 30 years and the years before, plus its group's for the heat map. */
const TILE_CACHE_SIZE = 64;
/** How long a world tile is kept: GBIF's own counts change daily at most. */
const TILE_TTL_MS = 60 * 60 * 1000;

/**
 * World tiles' cells by URL, empty ones included. GBIF sends its tiles `no-store`, and Spread asks for the same years
 * again as its view, range or measure changes, so without this every change asks GBIF again.
 */
const tileCells = new LruCache<Hex[]>(TILE_CACHE_SIZE);

/** What an adjusted heat map divides each cell's records by, year by year. */
export interface HeatBaseline {
  /**
   * The property a cell's value goes in, which picks its bins: its `share` of the group's records, its `rate` per
   * million records of everything, or its `speciesShare` of the species' own records (far smaller shares).
   */
  property: 'share' | 'rate' | 'speciesShare';
  /** The baseline for a cell in a year. */
  at: (year: number, id: string) => number;
  /** The baseline for every cell together in a year, for the bars. */
  totalAt: (year: number) => number;
}

/** One year's bar: its `value`, of which `fresh` is cells first recorded that year (0 on the heat map). */
export interface SpreadBar {
  year: number;
  value: number;
  fresh: number;
}

/** Counts per place (a cell id or a country code). */
export type PlaceCounts = ReadonlyMap<string, number>;

/** Where a species' records are, cell by cell, and the year each cell was first recorded. */
export interface SpreadCells {
  hexes: ReadonlyMap<string, Hex>;
  /** A cell's first year; the year before the range for a cell recorded before it. */
  firstYears: ReadonlyMap<string, number>;
  /** Records per cell from every year before the range, for the heat map. */
  countsBefore: PlaceCounts;
  /** Records per cell in each year of the range, for the heat map. */
  countsByYear: ReadonlyMap<number, PlaceCounts>;
}

/**
 * The year each place's running total first reaches `minRecords`.
 * @param before Counts from every year before `first`; places they already cover get the year `first - 1`.
 * @param byYear Counts for each year from `first`.
 */
export function firstYears(
  before: PlaceCounts,
  byYear: ReadonlyMap<number, PlaceCounts>,
  first: number,
  minRecords = MIN_RECORDS,
) {
  const totals = new Map(before);
  const found = new Map<string, number>();
  for (const [place, total] of totals) if (total >= minRecords) found.set(place, first - 1);
  const years = [...byYear.keys()].sort((left, right) => left - right);
  for (const year of years) {
    for (const [place, count] of byYear.get(year)!) {
      const total = (totals.get(place) ?? 0) + count;
      totals.set(place, total);
      if (total >= minRecords && !found.has(place)) found.set(place, year);
    }
  }
  return found;
}

/**
 * The cells with each one's first year recounted from another minimum of records.
 * @returns The cells as they are for `MIN_RECORDS`, which they were loaded with.
 */
export function withMinRecords(cells: SpreadCells, minRecords: number): SpreadCells {
  if (minRecords === MIN_RECORDS || !cells.countsByYear.size) return cells;
  const first = Math.min(...cells.countsByYear.keys());
  return { ...cells, firstYears: firstYears(cells.countsBefore, cells.countsByYear, first, minRecords) };
}

/**
 * How many places were first recorded in each year of the range, and how many were recorded before each.
 * @returns One entry per year from `first` to `last`.
 */
export function yearlyArrivals(found: ReadonlyMap<string, number>, first: number, last: number) {
  const arrivals = Array<number>(last - first + 1).fill(0);
  let earlier = 0;
  for (const year of found.values()) {
    if (year < first) earlier++;
    else if (year <= last) arrivals[year - first]!++;
  }
  return arrivals.map((added, index) => {
    const before = earlier;
    earlier += added;
    return { year: first + index, added, before };
  });
}

/**
 * The bars for the first-records map showing each year alone: the cells with records that year, of which `fresh`
 * were first recorded in it.
 */
export function yearlyPresence(cells: SpreadCells, first: number, last: number): SpreadBar[] {
  return yearsFrom(first, last).map((year) => {
    let value = 0;
    let fresh = 0;
    for (const [id, count] of cells.countsByYear.get(year) ?? []) {
      const firstYear = cells.firstYears.get(id);
      if (!count || firstYear === undefined || firstYear > year) continue;
      value++;
      if (firstYear === year) fresh++;
    }
    return { year, value, fresh };
  });
}

/**
 * The bars for the heat map: every cell's records added up, each year alone or up to it, or against a baseline as
 * the map is (its share or rate of the baseline's total), so the bars read as the map does.
 */
export function yearlyHeat(
  cells: SpreadCells,
  [first, last]: readonly [number, number],
  isYearOnly: boolean,
  baseline: HeatBaseline | null,
): SpreadBar[] {
  // Up to a year, the counts run on from the range's start (and, unadjusted, the years before it), as the map's do.
  let count = isYearOnly || baseline ? 0 : sumOf(cells.countsBefore);
  let base = 0;
  const bars: SpreadBar[] = [];
  for (const year of [...cells.countsByYear.keys()].sort((left, right) => left - right)) {
    const yearCount = sumOf(cells.countsByYear.get(year)!);
    const yearBase = baseline?.totalAt(year) ?? 0;
    count = isYearOnly ? yearCount : count + yearCount;
    base = isYearOnly ? yearBase : base + yearBase;
    if (year >= first && year <= last) bars.push({ year, value: barValue(count, base, baseline), fresh: 0 });
  }
  return bars;
}

/** A bar's records, or their share or rate of the baseline. */
function barValue(count: number, base: number, baseline: HeatBaseline | null): number {
  if (!baseline) return count;
  return baseline.property === 'rate' ? perMillion(count, base) : shareOf(count, base);
}

/**
 * One cell's records each year of the range, as the map counts them: up to and including each year (from the years
 * before the range too), or each year alone.
 */
export function cellSeries(
  cells: SpreadCells,
  id: string,
  [first, last]: readonly [number, number],
  isYearOnly: boolean,
): number[] {
  let running = isYearOnly ? 0 : (cells.countsBefore.get(id) ?? 0);
  return yearsFrom(first, last).map((year) => {
    const inYear = cells.countsByYear.get(year)?.get(id) ?? 0;
    running = isYearOnly ? inYear : running + inYear;
    return running;
  });
}

/** Every year from `first` to `last`. */
function yearsFrom(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_unused, index) => first + index);
}

/**
 * The cells to draw for a year: those first recorded in it ("new") and those recorded before it.
 * @param isYearOnly Draw only the cells with records in the year itself.
 */
export function spreadCollection(cells: SpreadCells, year: number, isYearOnly = false): GeoJSON.FeatureCollection {
  const recordedInYear = cells.countsByYear.get(year);
  const features: GeoJSON.Feature[] = [];
  for (const [id, firstYear] of cells.firstYears) {
    const isNew = firstYear === year;
    if (firstYear > year || (isYearOnly && !recordedInYear?.get(id))) continue;
    const hex = cells.hexes.get(id)!;
    features.push({ ...hex, properties: { id, firstYear, state: isNew ? 'new' : 'before' } });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * The cells as a heat map: each with its records up to and including the year (`total`), or, against a baseline,
 * its `share` or `rate`. Records from before the range have no baseline, so an adjusted map starts at the range.
 * @param isYearOnly Count only the year's own records.
 * @param minRecords Cells with fewer records than this aren't drawn.
 */
export function heatCollection(
  cells: SpreadCells,
  year: number,
  isYearOnly = false,
  baseline: HeatBaseline | null = null,
  minRecords = 1,
): GeoJSON.FeatureCollection {
  const years = isYearOnly ? [year] : [...cells.countsByYear.keys()].filter((counted) => counted <= year);
  const start = isYearOnly || baseline ? new Map<string, number>() : cells.countsBefore;
  const features: GeoJSON.Feature[] = [];
  for (const [id, total] of sumCounts(
    start,
    years.map((counted) => cells.countsByYear.get(counted)),
  )) {
    const hex = cells.hexes.get(id);
    const value = baseline ? adjustedValue(baseline, years, id, total) : { total };
    if (hex && total > 0 && total >= minRecords && value) features.push({ ...hex, properties: { id, ...value } });
  }
  return { type: 'FeatureCollection', features };
}

/** Counts per place added up, from `start`. */
function sumCounts(start: PlaceCounts, counts: (PlaceCounts | undefined)[]): Map<string, number> {
  const totals = new Map(start);
  for (const yearCounts of counts) {
    for (const [id, count] of yearCounts ?? []) totals.set(id, (totals.get(id) ?? 0) + count);
  }
  return totals;
}

/** A cell's records against its baseline over the years; null with no baseline to compare with. */
function adjustedValue(baseline: HeatBaseline, years: number[], id: string, count: number) {
  const base = years.reduce((sum, year) => sum + baseline.at(year, id), 0);
  if (base <= 0) return null;
  const value = baseline.property === 'rate' ? perMillion(count, base) : shareOf(count, base);
  return { [baseline.property]: value };
}

/** The species' own records each year, every cell together, as a baseline for each cell's share of them. */
export function speciesBaseline(cells: SpreadCells): HeatBaseline {
  const totals = new Map([...cells.countsByYear].map(([year, counts]) => [year, sumOf(counts)]));
  const totalAt = (year: number) => totals.get(year) ?? 0;
  return { property: 'speciesShare', at: totalAt, totalAt };
}

/** Every count in a place's counts added up. */
function sumOf(counts: PlaceCounts): number {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
}

/** Records per cell in the world tile for `filter`. */
async function cellCounts(filter: OccurrenceFilter, signal: AbortSignal): Promise<Hex[]> {
  const url = worldTileUrl(filter, WORLD_HEX_PER_TILE);
  const cached = tileCells.get(url);
  if (cached) return cached;
  countRequest('tile');
  const response = await fetch(url, { signal });
  if (!response.ok && !(await isEmptyTile(response))) {
    if (response.status === 429 || response.status >= 500) $gbifStale.set(true);
    throw new Error(`Spread tile failed (${response.status})`);
  }
  const cells = response.ok ? await decodeOffThread(await response.arrayBuffer(), { x: 0, y: 0 }, 0) : [];
  tileCells.set(url, cells, TILE_TTL_MS);
  return cells;
}

/** Records per cell id from a world tile's cells, each cell counted once. */
function cellTotals(cells: Hex[]): PlaceCounts {
  return new Map([...mergeHexes([cells]).values()].map((hex) => [hex.properties.id, hex.properties.total]));
}

/** The world tiles for the years before the range and for each year in it, a few at a time. */
async function cellsByYear(filter: OccurrenceFilter, [first, last]: readonly [number, number], signal: AbortSignal) {
  const limit = pLimit(CONCURRENCY);
  const years = Array.from({ length: last - first + 1 }, (_unused, index) => first + index);
  const [before, ...perYear] = await Promise.all([
    limit(() => cellCounts({ ...filter, year: [MIN_YEAR, first - 1] }, signal)),
    ...years.map((year) => limit(() => cellCounts({ ...filter, year: [year, year] }, signal))),
  ]);
  return { before: before!, byYear: new Map(years.map((year, index) => [year, perYear[index]!])) };
}

/** Records per cell in each year of the range, for a filter without years: a group's, for the heat map's baseline. */
export async function loadCountsByYear(
  filter: OccurrenceFilter,
  [first, last]: readonly [number, number],
  signal: AbortSignal,
): Promise<Map<number, PlaceCounts>> {
  const limit = pLimit(CONCURRENCY);
  const years = Array.from({ length: last - first + 1 }, (_unused, index) => first + index);
  const counts = await Promise.all(
    years.map((year) => limit(async () => cellTotals(await cellCounts({ ...filter, year: [year, year] }, signal)))),
  );
  return new Map(years.map((year, index) => [year, counts[index]!]));
}

/** Each cell's first year in the range, for a filter without years. */
export async function loadSpreadCells(filter: OccurrenceFilter, range: readonly [number, number], signal: AbortSignal) {
  const { before, byYear } = await cellsByYear(filter, range, signal);
  const hexes = mergeHexes([before, ...byYear.values()]);
  const countsBefore = cellTotals(before);
  const countsByYear = new Map([...byYear].map(([year, cells]) => [year, cellTotals(cells)]));
  const found = firstYears(countsBefore, countsByYear, range[0]);
  return { hexes, firstYears: found, countsBefore, countsByYear } satisfies SpreadCells;
}

/** A country's records of the species: how many, and the year of the first (null when none has a year). */
export interface CountryRecords {
  code: string;
  count: number;
  firstYear: number | null;
}

/** Every country's records matching a filter, over all years whatever the filter's own (ISO codes). */
export async function loadCountryRecords(filter: OccurrenceFilter, signal: AbortSignal): Promise<CountryRecords[]> {
  const { year: _years, ...allYears } = filter;
  const counts = await countryYearCounts(allYears, { signal });
  return [...counts].map(([code, { count, years }]) => ({
    code,
    count,
    firstYear: years.size ? Math.min(...years.keys()) : null,
  }));
}
