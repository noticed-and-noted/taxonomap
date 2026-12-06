/**
 * Spread: where and when a species was first recorded, on Explore's own cells, from `SPREAD_GRID_LEVEL` down to
 * `SPREAD_FINEST_LEVEL` as the map zooms. GBIF's density tiles hold each cell's records year by year, so each tile is
 * asked for once: a whole-world tile finds the tiles holding records, then those tiles give the cells. A cell's first year is the year its running total reaches
 * `MIN_RECORDS`. GBIF leaves the years out of a common taxon's tiles; its cells' years then come from a whole-world
 * tile for each year, shared among the cells near each of its own. The cells' counts only colour the map: the numbers
 * shown are counted live. Each country's records over all years come from one GraphQL request.
 */
import pLimit from 'p-limit';
import {
  $gbifStale,
  countRequest,
  countryYearCounts,
  hexTileUrl,
  isEmptyTile,
  worldTileUrl,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { MIN_YEAR } from '~/lib/dates';
import { LruCache } from '~/lib/gbif/lru';
import { perMillion, shareOf } from './effort';
import { decodeOffThread } from '~/lib/map/hexDecoder';
import { HEX_PER_TILE, hexCentre, tilePosition, type Hex, type LngLat, type TileId } from '~/lib/map/occGrid';
import { mappedRecordsByYear } from './years';

/**
 * A cell counts from the year it has this many records, so one stray record doesn't mark an arrival, until the viewer
 * picks another minimum in Analyse's settings.
 */
export const MIN_RECORDS = 2;
/**
 * Explore's grid level that Spread's cells come from, so a cell opened in Explore is one of its own: 448 across the
 * world, about 90 km wide at the equator.
 */
export const SPREAD_GRID_LEVEL = 4;
/** The finest of Explore's grid levels Spread's cells follow the map's zoom down to: about 11 km wide. */
export const SPREAD_FINEST_LEVEL = 7;
/** Hex cells across the world tile that finds where the records are: the size of Spread's cells. */
const WORLD_HEX_PER_TILE = HEX_PER_TILE * 2 ** SPREAD_GRID_LEVEL;
/**
 * How far past a world tile's cell its records can lie, in tiles at `SPREAD_GRID_LEVEL`. The world tile moves each
 * record to its 512 px pixel's top-left corner (1/32 of a tile here), and a cell's home tile, the one that counts it
 * right, can be a cell's width (1/28) further.
 */
const TILE_MARGIN = 0.1;
/** A density tile's width in pixels, to which a whole-world tile moves each record. */
const TILE_PIXELS = 512;
/**
 * How far, in Spread's cells, a whole-world tile's records lie on average south-east of where it puts them: half a
 * pixel, as each moves to its pixel's top-left corner.
 */
const PIXEL_SNAP_CELLS = WORLD_HEX_PER_TILE / TILE_PIXELS / 2;
/**
 * How far from a world cell's records, in Spread's cells, the cells that share them lie: a world tile's cells are the
 * size of Spread's but sit off them, so each overlaps the two or three nearest.
 */
const SHARE_RADIUS_CELLS = 1;
/** A square and its eight neighbours, as steps across and down. */
const NEIGHBOUR_STEPS = [-1, 0, 1].flatMap((columnStep) => [-1, 0, 1].map((rowStep) => [columnStep, rowStep] as const));
/** Requests in flight at once. */
const CONCURRENCY = 6;
/** Tiles kept: a widespread species' tiles and its group's in the same places, for the heat map. */
const TILE_CACHE_SIZE = 512;
/** How long a tile is kept: GBIF's own counts change daily at most. */
const TILE_TTL_MS = 60 * 60 * 1000;

/**
 * Tiles' cells by URL, empty ones included. GBIF sends its tiles `no-store`, and Spread asks for the same tiles again
 * as its view, range or measure changes, so without this every change asks GBIF again.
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
  /** The tiles the cells came from, at the level they were loaded at, where a baseline's cells are looked up too. */
  tiles: readonly TileId[];
  hexes: ReadonlyMap<string, Hex>;
  /** A cell's first year; the year before the range for a cell recorded before it. */
  firstYears: ReadonlyMap<string, number>;
  /** Records per cell from every year before the range, for the heat map. */
  countsBefore: PlaceCounts;
  /** Records per cell in each year of the range, for the heat map. */
  countsByYear: ReadonlyMap<number, PlaceCounts>;
  /** The one year the cells are right for, when loaded a year at a time (see `loadSpreadStep`); absent otherwise. */
  stepYear?: number;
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

/** Records each year, every cell together: before the years loaded, and in each of them. */
export interface YearlyTotals {
  before: number;
  byYear: ReadonlyMap<number, number>;
}

/** The cells' records each year added up, for bars over part of the map (estimates, from the tiles). */
export function cellTotals(cells: SpreadCells): YearlyTotals {
  const byYear = new Map([...cells.countsByYear].map(([year, counts]) => [year, sumOf(counts)]));
  return { before: sumOf(cells.countsBefore), byYear };
}

/**
 * Live yearly counts arranged as the cells' are, over the years the cells were loaded for.
 * @param counts Records by year, every year.
 */
export function totalsOver(counts: ReadonlyMap<number, number>, cells: SpreadCells): YearlyTotals {
  const loadedYears = [...cells.countsByYear.keys()];
  const first = Math.min(...loadedYears);
  let before = 0;
  for (const [year, count] of counts) if (year >= MIN_YEAR && year < first) before += count;
  return { before, byYear: new Map(loadedYears.map((year) => [year, counts.get(year) ?? 0])) };
}

/**
 * The bars for the heat map: the records added up, each year alone or up to it, or against a baseline as the map is
 * (their share or rate of the baseline's total), so the bars read as the map does.
 */
export function yearlyHeat(
  totals: YearlyTotals,
  [first, last]: readonly [number, number],
  isYearOnly: boolean,
  baseline: HeatBaseline | null,
): SpreadBar[] {
  // Up to a year, the counts run on from the years loaded (and, unadjusted, the years before them), as the map's do.
  let count = isYearOnly || baseline ? 0 : totals.before;
  let base = 0;
  const bars: SpreadBar[] = [];
  for (const year of [...totals.byYear.keys()].sort((left, right) => left - right)) {
    const yearCount = totals.byYear.get(year)!;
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

/**
 * A baseline that is the same for every cell: a total each year (the species' own records, or everything's).
 * @param property What a cell's value against it is: its `speciesShare` or its `rate`.
 */
export function totalsBaseline(property: 'speciesShare' | 'rate', totals: ReadonlyMap<number, number>): HeatBaseline {
  const totalAt = (year: number) => totals.get(year) ?? 0;
  return { property, at: totalAt, totalAt };
}

/** Every count in a place's counts added up. */
function sumOf(counts: PlaceCounts): number {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
}

/** A tile's hexes with their records by year, from the cache or GBIF. */
async function tileHexes(url: string, tile: TileId, level: number, signal: AbortSignal): Promise<Hex[]> {
  const cached = tileCells.get(url);
  if (cached) return cached;
  countRequest('tile');
  const response = await fetch(url, { signal });
  if (!response.ok && !(await isEmptyTile(response))) {
    if (response.status === 429 || response.status >= 500) $gbifStale.set(true);
    throw new Error(`Spread tile failed (${response.status})`);
  }
  const cells = response.ok
    ? await decodeOffThread(await response.arrayBuffer(), tile, level, { withYears: true })
    : [];
  tileCells.set(url, cells, TILE_TTL_MS);
  return cells;
}

/** Each world tile's own cells, by the tile's cells as cached, so a tile read again gives the same array. */
const homeCells = new WeakMap<readonly Hex[], Hex[]>();

/** The whole world's cells for `filter`, each counted once. */
async function worldHexes(filter: OccurrenceFilter, signal: AbortSignal): Promise<Hex[]> {
  const hexes = await tileHexes(worldTileUrl(filter, WORLD_HEX_PER_TILE), { x: 0, y: 0 }, 0, signal);
  const known = homeCells.get(hexes);
  if (known) return known;
  // Copies past the antimeridian, in the tile's padding, would count twice.
  const home = hexes.filter((hex) => hex.properties.home);
  homeCells.set(hexes, home);
  return home;
}

/** Spread's grid level for the map's: the map's own, kept between `SPREAD_GRID_LEVEL` and `SPREAD_FINEST_LEVEL`. */
export function spreadLevel(mapLevel: number): number {
  return Math.min(SPREAD_FINEST_LEVEL, Math.max(SPREAD_GRID_LEVEL, mapLevel));
}

/**
 * Whether Spread loads a taxon's cells a year at a time: finer than `SPREAD_GRID_LEVEL` for a taxon whose tiles carry
 * no years, where a world tile for each year is too coarse to date the cells.
 */
export const loadsByStep = (level: number, hasYearCounts: boolean) => !hasYearCounts && level > SPREAD_GRID_LEVEL;

/** The tile at a coarser level that holds this one. */
export function parentTile(tile: TileId, level: number, parentLevel: number): TileId {
  const steps = level - parentLevel;
  return { x: tile.x >> steps, y: tile.y >> steps };
}

/** The cells in these tiles at `level`, each from its home tile, a few tiles at a time. */
async function gridHexes(
  filter: OccurrenceFilter,
  tiles: readonly TileId[],
  level: number,
  signal: AbortSignal,
): Promise<Hex[]> {
  const limit = pLimit(CONCURRENCY);
  const perTile = await Promise.all(
    tiles.map((tile) => limit(() => tileHexes(hexTileUrl(filter, HEX_PER_TILE, level, tile), tile, level, signal))),
  );
  // A cell near a tile's edge comes in its neighbours' padding too, miscounted there (see mergeHexes).
  return perTile.flat().filter((hex) => hex.properties.home);
}

/**
 * The tiles at `level` that can hold the records of a whole-world tile's cells.
 * @param hexes The world tile's cells.
 */
export function recordTiles(hexes: readonly Hex[], level: number): TileId[] {
  const tiles = new Map<string, TileId>();
  for (const hex of hexes) {
    const corners = hex.geometry.coordinates[0]!.map((point) => tilePosition(point as LngLat, level));
    const columns = corners.map((corner) => corner.x);
    const rows = corners.map((corner) => corner.y);
    const box = {
      left: Math.min(...columns) - TILE_MARGIN,
      right: Math.max(...columns) + TILE_MARGIN,
      top: Math.min(...rows) - TILE_MARGIN,
      bottom: Math.max(...rows) + TILE_MARGIN,
    };
    for (const tile of tilesInBox(box, level)) tiles.set(`${tile.x}/${tile.y}`, tile);
  }
  return [...tiles.values()];
}

/**
 * The tiles at `level` a map's bounds cover.
 * @param bounds West, south, east and north; east may be past 180 where the bounds cross the antimeridian.
 */
export function boundsTiles([west, south, east, north]: readonly [number, number, number, number], level: number) {
  const northWest = tilePosition([west, north], level);
  const southEast = tilePosition([east < west ? east + 360 : east, south], level);
  return tilesInBox({ left: northWest.x, right: southEast.x, top: northWest.y, bottom: southEast.y }, level);
}

/** A box in tile units at one level, x unwrapped. */
interface TileBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The tiles a box touches: columns wrapping at the antimeridian, rows kept on the map. */
function tilesInBox({ left, right, top, bottom }: TileBox, level: number): TileId[] {
  const tileCount = 2 ** level;
  const firstRow = Math.max(0, Math.floor(top));
  const lastRow = Math.min(tileCount - 1, Math.floor(bottom));
  const tiles: TileId[] = [];
  for (let column = Math.floor(left); column <= Math.floor(right); column++) {
    const wrappedColumn = ((column % tileCount) + tileCount) % tileCount;
    for (let row = firstRow; row <= lastRow; row++) tiles.push({ x: wrappedColumn, y: row });
  }
  return tiles;
}

/** A cell's records before the range and in each year of it. */
interface YearlyCounts {
  before: PlaceCounts;
  byYear: ReadonlyMap<number, PlaceCounts>;
}

/**
 * Each cell's records before the range and in each year of it: from the cells' own records by year, or, for taxa
 * whose tiles carry none (GBIF leaves them out for common ones), from a whole-world tile for each year.
 */
async function cellCounts(
  filter: OccurrenceFilter,
  cells: readonly Hex[],
  range: readonly [number, number],
  signal: AbortSignal,
): Promise<YearlyCounts> {
  // A view of only empty tiles has nothing to count, and no reason to fetch the world's tiles.
  if (!cells.length) return { before: new Map(), byYear: new Map() };
  return hasYearCounts(cells) ? yearlyCounts(cells, range) : worldYearCounts(filter, cells, range, signal);
}

/**
 * Each cell's records year by year from whole-world tiles, each world cell's records shared among the cells near it.
 * shortcut: a world tile's cells sit off Spread's, so a cell's colour is an estimate (and a cell at the edge of the
 * tiles loaded takes records its unloaded neighbours would share); the numbers Spread shows come from live counts.
 */
async function worldYearCounts(
  filter: OccurrenceFilter,
  cells: readonly Hex[],
  range: readonly [number, number],
  signal: AbortSignal,
): Promise<YearlyCounts> {
  const finder = nearbyCellsFinder(cells);
  const world = await worldCellsByYear(filter, range, signal);
  const share = ([year, hexes]: [number, Hex[]]) => [year, sharedCounts(hexes, finder)] as const;
  const byYear = new Map(await mapYielding([...world.byYear], share, signal));
  return { before: sharedCounts(world.before, finder), byYear };
}

/** A frame's worth of work, after which a long loop gives the page a turn, so zooming and panning stay smooth. */
const WORK_BUDGET_MS = 16;

/**
 * Maps over items, giving the page a turn whenever a frame's worth of work has run.
 * @throws When the signal aborts while the page has its turn.
 */
async function mapYielding<Item, Result>(
  items: readonly Item[],
  work: (item: Item) => Result,
  signal: AbortSignal,
): Promise<Result[]> {
  const results: Result[] = [];
  let turnStart = performance.now();
  for (const item of items) {
    if (performance.now() - turnStart > WORK_BUDGET_MS) {
      await new Promise((resolve) => setTimeout(resolve));
      signal.throwIfAborted();
      turnStart = performance.now();
    }
    results.push(work(item));
  }
  return results;
}

/** The whole world's cells from a whole-world tile for each year of the range, and one for the years before it. */
async function worldCellsByYear(
  filter: OccurrenceFilter,
  [first, last]: readonly [number, number],
  signal: AbortSignal,
): Promise<{ before: Hex[]; byYear: Map<number, Hex[]> }> {
  const limit = pLimit(CONCURRENCY);
  const cellsIn = (years: readonly [number, number]) => limit(() => worldHexes({ ...filter, year: years }, signal));
  const [before, ...inYears] = await Promise.all([
    first > MIN_YEAR ? cellsIn([MIN_YEAR, first - 1]) : [],
    ...yearsFrom(first, last).map((year) => cellsIn([year, year])),
  ]);
  return { before: before!, byYear: new Map(inYears.map((hexes, index) => [first + index, hexes])) };
}

/**
 * A world tile's records shared among the cells near each of its cells, in proportion to the cells' records over all
 * years, so a year's records fall where the species is recorded most; those with no cell near are left out. Only the
 * world cells in the squares around the cells are visited: a group's tiles hold far more cells than a species has.
 */
function sharedCounts(worldCells: readonly Hex[], finder: NearbyCellsFinder): Map<string, number> {
  const counts = new Map<string, number>();
  const bySquare = worldSquares(worldCells);
  for (const key of finder.squares) {
    for (const worldCell of bySquare.get(key) ?? []) {
      const nearby = finder.near(worldCell);
      const weightTotal = nearby.reduce((sum, cell) => sum + cell.weight, 0);
      for (const { id, weight } of nearby) {
        const share = weight / weightTotal;
        counts.set(id, (counts.get(id) ?? 0) + worldCell.hex.properties.total * share);
      }
    }
  }
  return counts;
}

/** A cell near a grid position, weighted by its records over all years. */
interface NearbyCell {
  id: string;
  weight: number;
}

/** A world cell at its grid position, nudged to the middle of the tile pixel it was snapped to. */
interface PlacedWorldCell {
  hex: Hex;
  column: number;
  row: number;
}

/** Finds the cells near world cells: the squares holding any, and those within reach of a world cell. */
interface NearbyCellsFinder {
  /** The keys of the cell-sized squares a world cell must be in to have any cell near it. */
  squares: ReadonlySet<string>;
  /** The cells within `SHARE_RADIUS_CELLS` of a world cell, or the nearest within a cell's square around it. */
  near: (worldCell: PlacedWorldCell) => NearbyCell[];
}

/** A point's position in Spread's cells across the world, from its top-left corner. */
function gridPosition(point: LngLat): [number, number] {
  const tile = tilePosition(point, SPREAD_GRID_LEVEL);
  const column = tile.x * HEX_PER_TILE;
  return [((column % WORLD_HEX_PER_TILE) + WORLD_HEX_PER_TILE) % WORLD_HEX_PER_TILE, tile.y * HEX_PER_TILE];
}

/** A cell placed at its grid position, weighted by its records over all years. */
interface PlacedCell extends NearbyCell {
  column: number;
  row: number;
}

/** The key of the cell-sized square holding a grid position. */
const squareKey = (column: number, row: number) => `${Math.floor(column)}/${Math.floor(row)}`;

/** Adds an item to the list under a key. */
function addTo<Item>(lists: Map<string, Item[]>, key: string, item: Item): void {
  const list = lists.get(key);
  if (list) list.push(item);
  else lists.set(key, [item]);
}

/** Each world tile's cells placed by square, worked out once per tile, as every zoom and pan shares them again. */
const placedWorldCells = new WeakMap<readonly Hex[], Map<string, PlacedWorldCell[]>>();

/** A world tile's cells by the cell-sized square their nudged position falls in. */
function worldSquares(worldCells: readonly Hex[]): Map<string, PlacedWorldCell[]> {
  const known = placedWorldCells.get(worldCells);
  if (known) return known;
  const squares = new Map<string, PlacedWorldCell[]>();
  for (const hex of worldCells) {
    const [column, row] = gridPosition(hexCentre(hex));
    const placed = { hex, column: (column + PIXEL_SNAP_CELLS) % WORLD_HEX_PER_TILE, row: row + PIXEL_SNAP_CELLS };
    addTo(squares, squareKey(placed.column, placed.row), placed);
  }
  placedWorldCells.set(worldCells, squares);
  return squares;
}

/** Finds the cells near a world cell, looking only in the cell-sized squares around it. */
function nearbyCellsFinder(cells: readonly Hex[]): NearbyCellsFinder {
  const squares = new Map<string, PlacedCell[]>();
  for (const cell of cells) {
    const [column, row] = gridPosition(hexCentre(cell));
    // At least 1, so a cell's share is defined even if the tile gave it no records.
    addTo(squares, squareKey(column, row), {
      id: cell.properties.id,
      column,
      row,
      weight: Math.max(cell.properties.total, 1),
    });
  }
  // The same world cells, by id, come back in every year's tile, so each is looked up once.
  const found = new Map<string, NearbyCell[]>();
  const near = (worldCell: PlacedWorldCell) => {
    const id = worldCell.hex.properties.id;
    const known = found.get(id);
    if (known) return known;
    const nearby = cellsNearPosition(squares, worldCell.column, worldCell.row);
    found.set(id, nearby);
    return nearby;
  };
  return { squares: squaresAround(squares.keys()), near };
}

/** The squares beside and including these, wrapping round the world, where a world cell can find a cell near. */
function squaresAround(keys: Iterable<string>): Set<string> {
  const around = new Set<string>();
  for (const key of keys) {
    const [column, row] = key.split('/').map(Number) as [number, number];
    for (const [columnStep, rowStep] of NEIGHBOUR_STEPS) {
      around.add(squareKey((column + columnStep + WORLD_HEX_PER_TILE) % WORLD_HEX_PER_TILE, row + rowStep));
    }
  }
  return around;
}

/** The placed cells within `SHARE_RADIUS_CELLS` of a grid position, or the nearest in the squares around it. */
function cellsNearPosition(squares: ReadonlyMap<string, PlacedCell[]>, column: number, row: number): NearbyCell[] {
  const candidates = NEIGHBOUR_STEPS.flatMap(([columnStep, rowStep]) => {
    const wrapped = (column + columnStep + WORLD_HEX_PER_TILE) % WORLD_HEX_PER_TILE;
    return (squares.get(squareKey(wrapped, row + rowStep)) ?? []).map((candidate) => {
      const across = Math.abs(candidate.column - column);
      return {
        ...candidate,
        distance: Math.hypot(Math.min(across, WORLD_HEX_PER_TILE - across), candidate.row - row),
      };
    });
  });
  const within = candidates.filter((candidate) => candidate.distance <= SHARE_RADIUS_CELLS);
  const nearest = candidates.sort((left, right) => left.distance - right.distance).slice(0, 1);
  return within.length ? within : nearest;
}

/** A cell's records by year, as its tile gives them; none for a tile decoded without them. */
const yearCountsOf = (hex: Hex): Record<string, number> => hex.properties.years ?? {};

/** Whether the tile gave its cells' records by year: GBIF leaves them out of a common taxon's tiles. */
const hasYearCounts = (hexes: readonly Hex[]) => hexes.some((hex) => Object.keys(yearCountsOf(hex)).length);

/** Each cell's records before the range and in each year of it, from the cells' records by year. */
function yearlyCounts(hexes: readonly Hex[], [first, last]: readonly [number, number]): YearlyCounts {
  const before = new Map<string, number>();
  const byYear = new Map(yearsFrom(first, last).map((year) => [year, new Map<string, number>()]));
  for (const hex of hexes) {
    for (const [yearKey, count] of Object.entries(yearCountsOf(hex))) {
      const year = Number(yearKey);
      // Below MIN_YEAR is GBIF's "0" for records with no year, and dates too early to trust.
      if (year < MIN_YEAR || year > last) continue;
      const counts = year < first ? before : byYear.get(year)!;
      counts.set(hex.properties.id, (counts.get(hex.properties.id) ?? 0) + count);
    }
  }
  return { before, byYear };
}

/** A cell as Spread keeps it: its outline and id, without the records by year it was decoded with. */
function withoutYears(hex: Hex): Hex {
  const { years: _years, ...properties } = hex.properties;
  return { ...hex, properties };
}

/** A baseline's records per cell in each year of the range, and every cell's together each year. */
export interface BaselineCounts {
  byYear: ReadonlyMap<number, PlaceCounts>;
  totals: ReadonlyMap<number, number>;
  /** The grid level of the cells counted, so cells at another level never read them. */
  level: number;
}

/**
 * Records per cell in each year of the range, for a filter without years (a group's, for the heat map's baseline),
 * in the species' tiles, and the whole world's mapped records each year, counted live as the bars show them.
 * @param level The tiles' grid level, the species' cells'.
 */
export async function loadCountsByYear(
  filter: OccurrenceFilter,
  tiles: readonly TileId[],
  range: readonly [number, number],
  signal: AbortSignal,
  level = SPREAD_GRID_LEVEL,
): Promise<BaselineCounts> {
  const [cells, totals] = await Promise.all([
    gridHexes(filter, tiles, level, signal),
    mappedRecordsByYear(filter, signal),
  ]);
  const { byYear } = await cellCounts(filter, cells, range, signal);
  return { byYear, totals, level };
}

/**
 * Spread's whole-world picture: its cells in a whole-world tile, as large as Spread's own (but not on its grid), with
 * each one's first year, for the bars, the timeline and the cell counts; and the tiles at `SPREAD_GRID_LEVEL` that
 * hold records, from which Spread's own cells load as they are shown.
 */
export interface SpreadSummary {
  cells: SpreadCells;
  recordTiles: readonly TileId[];
  /** Whether the taxon's tiles carry each cell's records by year, so its cells can be finer than the world's. */
  hasYearCounts: boolean;
}

/** Spread's whole-world picture for a filter without years (see SpreadSummary). */
export async function loadSpreadSummary(
  filter: OccurrenceFilter,
  range: readonly [number, number],
  signal: AbortSignal,
): Promise<SpreadSummary> {
  const world = await worldHexes(filter, signal);
  const isYearly = hasYearCounts(world);
  const { before, byYear } = isYearly ? yearlyCounts(world, range) : await worldCountsByYear(filter, range, signal);
  const hexes = new Map(world.map((hex) => [hex.properties.id, withoutYears(hex)]));
  const cells = {
    tiles: [],
    hexes,
    firstYears: firstYears(before, byYear, range[0]),
    countsBefore: before,
    countsByYear: byYear,
  };
  return { cells, recordTiles: recordTiles(world, SPREAD_GRID_LEVEL), hasYearCounts: isYearly };
}

/** Each world cell's records year by year, from a whole-world tile for each year (cells keep their ids across them). */
async function worldCountsByYear(
  filter: OccurrenceFilter,
  range: readonly [number, number],
  signal: AbortSignal,
): Promise<YearlyCounts> {
  const world = await worldCellsByYear(filter, range, signal);
  const countsOf = (hexes: readonly Hex[]) => new Map(hexes.map((hex) => [hex.properties.id, hex.properties.total]));
  return {
    before: countsOf(world.before),
    byYear: new Map([...world.byYear].map(([year, hexes]) => [year, countsOf(hexes)])),
  };
}

/**
 * Spread's own cells in these tiles, with each one's first year, for a filter without years.
 * @param level The tiles' grid level.
 */
export async function loadSpreadCells(
  filter: OccurrenceFilter,
  range: readonly [number, number],
  tiles: readonly TileId[],
  signal: AbortSignal,
  level = SPREAD_GRID_LEVEL,
): Promise<SpreadCells> {
  const cells = await gridHexes(filter, tiles, level, signal);
  const { before, byYear } = await cellCounts(filter, cells, range, signal);
  const hexes = new Map(cells.map((hex) => [hex.properties.id, withoutYears(hex)]));
  const found = firstYears(before, byYear, range[0]);
  return { tiles, hexes, firstYears: found, countsBefore: before, countsByYear: byYear };
}

/**
 * Spread's own cells in these tiles as they stand in `year`, for a taxon whose tiles carry no years (see
 * `loadsByStep`): from tiles of the records up to the year, up to each of the two before it, and up to the range's
 * start. The year and the one before it get their own records, so the map, a year alone and a cell's change read
 * right; everything earlier in the range is put in the year before those, as the map needs only to know it came
 * before. Stepping on a year asks for one new tile per tile, as the others are kept.
 * shortcut: the cells hold only the years around `year`, so a GIF can't use them: the share card loads level 4.
 */
export async function loadSpreadStep(
  filter: OccurrenceFilter,
  range: readonly [number, number],
  year: number,
  tiles: readonly TileId[],
  signal: AbortSignal,
  level: number,
): Promise<SpreadCells> {
  const [first, last] = range;
  const cuts = [...new Set([first - 1, year - 2, year - 1, year].map((cut) => Math.max(cut, first - 1)))];
  const recorded = await Promise.all(cuts.map((cut) => recordsUpTo(filter, cut, tiles, level, signal)));
  const totals = recorded.map(totalsOf);
  const countsBefore = totals[0]!;
  const countsByYear = new Map(yearsFrom(first, last).map((rangeYear) => [rangeYear, new Map<string, number>()]));
  cuts.slice(1).forEach((cut, index) => countsByYear.set(cut, gained(totals[index]!, totals[index + 1]!)));
  const hexes = new Map(recorded.at(-1)!.map((hex) => [hex.properties.id, withoutYears(hex)]));
  const found = firstYears(countsBefore, countsByYear, first);
  return { tiles, hexes, firstYears: found, countsBefore, countsByYear, stepYear: year };
}

/** The cells in these tiles with their records up to and including `year`; none before any year is trusted. */
function recordsUpTo(
  filter: OccurrenceFilter,
  year: number,
  tiles: readonly TileId[],
  level: number,
  signal: AbortSignal,
): Promise<Hex[]> {
  if (year < MIN_YEAR) return Promise.resolve([]);
  return gridHexes({ ...filter, year: [MIN_YEAR, year] }, tiles, level, signal);
}

/** Each cell's records, by id. */
const totalsOf = (hexes: readonly Hex[]): Map<string, number> =>
  new Map(hexes.map((hex) => [hex.properties.id, hex.properties.total]));

/** The records each cell gained from one running total to a later one. */
function gained(before: PlaceCounts, after: PlaceCounts): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [id, total] of after) {
    // Never below zero, should two tiles' counts disagree.
    const added = total - (before.get(id) ?? 0);
    if (added > 0) counts.set(id, added);
  }
  return counts;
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
