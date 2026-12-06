/**
 * Spread's own cells, loaded tile by tile as they are shown: the tiles at Spread's grid level that lie where the
 * species has records (from its whole-world picture) and that the map, or the share card's preview, has shown. Each
 * load covers every tile shown so far for that level (and, loading by step, that year), as Spread keeps the tiles it
 * has fetched, so only the new ones go to GBIF. A new level or year starts afresh, its cells replacing the last ones
 * once they land.
 */
import { loadsByStep, loadSpreadCells, loadSpreadStep, parentTile, SPREAD_GRID_LEVEL } from '~/lib/analyse/spread';
import type { OccurrenceFilter } from '~/lib/gbif';
import { tileCoordinateKey, type TileId } from '~/lib/map/occGrid';
import { $analyseYears, yearsIncluded } from './analyse';
import { $analyseFilter } from './map-filter';
import { $loadedSpreadCells, $spreadLevel, $spreadSummary, $spreadTilesLoading, $spreadYear } from './spread';

/** What the cells are loaded for: a grid level, and the year when they are loaded by step (null otherwise). */
interface CellsWanted {
  level: number;
  year: number | null;
}

/** What the tiles asked for are for. */
let wantedFor: CellsWanted = { level: SPREAD_GRID_LEVEL, year: null };
/** The tiles asked for since the species, range, level or step last changed, by key. */
let wanted = new Map<string, TileId>();
/** What `$loadedSpreadCells` were loaded for. */
let loadedFor: CellsWanted | null = null;
/** Aborts the loads being forgotten. */
let controller = new AbortController();
/** Loads still running, so `$spreadTilesLoading` holds until the last ends. */
let running = 0;
/** The load started last, which covers every tile asked for. */
let latestLoad: Promise<void> = Promise.resolve();

/** Whether two loads are for the same cells. */
const isSameWant = (left: CellsWanted | null, right: CellsWanted) =>
  left?.level === right.level && left.year === right.year;

/** Forgets the tiles asked for, and stops their loads, keeping the cells shown. */
function forgetWanted(wantedNow: CellsWanted): void {
  controller.abort();
  controller = new AbortController();
  wantedFor = wantedNow;
  wanted = new Map();
  running = 0;
  latestLoad = Promise.resolve();
  $spreadTilesLoading.set(false);
}

/** Forgets the tiles shown, and stops their loads, for a new species or range. */
export function resetSpreadTiles(): void {
  forgetWanted({ level: SPREAD_GRID_LEVEL, year: null });
  loadedFor = null;
  $loadedSpreadCells.set(null);
  $spreadLevel.set(SPREAD_GRID_LEVEL);
}

/**
 * Loads Spread's cells in these tiles, those where the species has records, along with every tile shown before for
 * the same level (and, loading by step, Spread's year; see `loadsByStep`).
 * @param level The grid level the tiles are at, Spread's (see `spreadLevel`).
 * @returns Once `$loadedSpreadCells` holds them: when the load already under way for them ends, if one is.
 * @throws When GBIF can't send a tile.
 */
export function showSpreadTiles(tiles: readonly TileId[], level = SPREAD_GRID_LEVEL): Promise<void> {
  const summary = $spreadSummary.get();
  const analyse = $analyseFilter.get();
  if (!summary || !analyse) return Promise.resolve();
  const wantedNow = { level, year: loadsByStep(level, summary.hasYearCounts) ? $spreadYear.get() : null };
  if (!isSameWant(wantedFor, wantedNow)) forgetWanted(wantedNow);
  const recorded = new Set(summary.recordTiles.map(tileCoordinateKey));
  const isRecorded = (tile: TileId) => recorded.has(tileCoordinateKey(parentTile(tile, level, SPREAD_GRID_LEVEL)));
  const fresh = tiles.filter((tile) => isRecorded(tile) && !wanted.has(tileCoordinateKey(tile)));
  if (!fresh.length && isSameWant(loadedFor, wantedNow)) return latestLoad;
  for (const tile of fresh) wanted.set(tileCoordinateKey(tile), tile);
  const { year: _years, ...filter } = analyse;
  latestLoad = loadWanted(filter, wantedNow, controller.signal);
  return latestLoad;
}

/** Loads the cells in every tile asked for, keeping them unless a larger load for the same cells has landed first. */
async function loadWanted(filter: OccurrenceFilter, wantedNow: CellsWanted, signal: AbortSignal): Promise<void> {
  running++;
  $spreadTilesLoading.set(true);
  try {
    const range = yearsIncluded($analyseYears.get());
    const tiles = [...wanted.values()];
    const { level, year } = wantedNow;
    const loaded =
      year === null
        ? await loadSpreadCells(filter, range, tiles, signal, level)
        : await loadSpreadStep(filter, range, year, tiles, signal, level);
    // A later load for the same cells covers at least as many tiles, so only one as large replaces it.
    const kept = isSameWant(loadedFor, wantedNow) ? $loadedSpreadCells.get() : null;
    if (signal.aborted || loaded.tiles.length < (kept?.tiles.length ?? 0)) return;
    loadedFor = wantedNow;
    $spreadLevel.set(level);
    $loadedSpreadCells.set(loaded);
  } finally {
    if (!signal.aborted && --running === 0) $spreadTilesLoading.set(false);
  }
}
