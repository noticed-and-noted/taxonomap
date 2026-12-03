/**
 * Spread's own cells, loaded tile by tile as they are shown: the tiles at `SPREAD_GRID_LEVEL` that hold the species'
 * records (from its whole-world picture) and that the map, or the share card's preview, has shown. Each load covers
 * every tile shown so far, as Spread keeps the tiles it has fetched, so only the new ones go to GBIF.
 */
import { loadSpreadCells } from '~/lib/analyse/spread';
import type { OccurrenceFilter } from '~/lib/gbif';
import { tileCoordinateKey, type TileId } from '~/lib/map/occGrid';
import { $analyseYears, yearsIncluded } from './analyse';
import { $analyseFilter } from './map-filter';
import { $loadedSpreadCells, $spreadSummary, $spreadTilesLoading } from './spread';

/** The tiles asked for since the species or range last changed, by key. */
let wanted = new Map<string, TileId>();
/** Aborts the loads for the species and range being forgotten. */
let controller = new AbortController();
/** Loads still running, so `$spreadTilesLoading` holds until the last ends. */
let running = 0;
/** The load started last, which covers every tile asked for. */
let latestLoad: Promise<void> = Promise.resolve();

/** Forgets the tiles shown, and stops their loads, for a new species or range. */
export function resetSpreadTiles(): void {
  controller.abort();
  controller = new AbortController();
  wanted = new Map();
  running = 0;
  latestLoad = Promise.resolve();
  $spreadTilesLoading.set(false);
  $loadedSpreadCells.set(null);
}

/**
 * Loads Spread's cells in these tiles, those holding records, along with every tile shown before.
 * @returns Once `$loadedSpreadCells` holds them: when the load already under way for them ends, if one is.
 * @throws When GBIF can't send a tile.
 */
export function showSpreadTiles(tiles: readonly TileId[]): Promise<void> {
  const summary = $spreadSummary.get();
  const analyse = $analyseFilter.get();
  if (!summary || !analyse) return Promise.resolve();
  const recorded = new Set(summary.recordTiles.map(tileCoordinateKey));
  const fresh = tiles.filter((tile) => recorded.has(tileCoordinateKey(tile)) && !wanted.has(tileCoordinateKey(tile)));
  if (!fresh.length && $loadedSpreadCells.get()) return latestLoad;
  for (const tile of fresh) wanted.set(tileCoordinateKey(tile), tile);
  const { year: _years, ...filter } = analyse;
  latestLoad = loadWanted(filter, controller.signal);
  return latestLoad;
}

/** Loads the cells in every tile asked for, keeping them unless a larger load has landed first. */
async function loadWanted(filter: OccurrenceFilter, signal: AbortSignal): Promise<void> {
  running++;
  $spreadTilesLoading.set(true);
  try {
    const loaded = await loadSpreadCells(filter, yearsIncluded($analyseYears.get()), [...wanted.values()], signal);
    // A later load covers at least as many tiles, so only a load as large as the one kept replaces it.
    const kept = $loadedSpreadCells.get();
    if (!signal.aborted && loaded.tiles.length >= (kept?.tiles.length ?? 0)) $loadedSpreadCells.set(loaded);
  } finally {
    if (!signal.aborted && --running === 0) $spreadTilesLoading.set(false);
  }
}
