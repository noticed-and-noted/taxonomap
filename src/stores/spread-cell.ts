/**
 * A Spread cell counted live, year by year, over its outline. The tile counts that colour Spread's map are estimates,
 * so the cell's tip, its change on the year before and its sparkline say these counts instead.
 */
import {
  cellSeries,
  firstYears,
  heatCollection,
  totalsOver,
  type HeatBaseline,
  type SpreadCells,
} from '~/lib/analyse/spread';
import { spreadCellChange } from '~/lib/analyse/cellChange';
import { mappedRecordsByYear } from '~/lib/analyse/years';
import type { OccurrenceFilter } from '~/lib/gbif';
import { LruCache } from '~/lib/gbif/lru';
import { HOVER_DELAY_MS } from '~/lib/map/cellCounts';
import { geometryOf } from '~/lib/map/style';
import { $analyseGroup, $analyseMinRecords, $spreadHeat, $spreadYearOnly } from './analyse';
import { $analyseFilter } from './map-filter';
import { $loadedSpreadCells, $spreadHeatBaseline, $spreadRange, $spreadYear } from './spread';

/** Cells' counts kept: more than a viewer hovers in a sitting. */
const CELLS_KEPT = 300;
/** How long a cell's counts are kept: GBIF's own counts change daily at most. */
const COUNTS_TTL_MS = 60 * 60 * 1000;

const countsByCell = new LruCache<Map<number, number>>(CELLS_KEPT);
const inFlight = new Map<string, Promise<Map<number, number>>>();

/** A cell's mapped records each year under a filter (its years ignored), fetched once however often asked. */
function cellRecordsByYear(filter: OccurrenceFilter, wkt: string): Promise<Map<number, number>> {
  const key = `${JSON.stringify(filter)}|${wkt}`;
  const known = countsByCell.get(key);
  if (known) return Promise.resolve(known);
  let pending = inFlight.get(key);
  if (!pending) {
    pending = mappedRecordsByYear({ ...filter, geometry: wkt }, new AbortController().signal)
      .then((counts) => {
        countsByCell.set(key, counts, COUNTS_TTL_MS);
        return counts;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return pending;
}

/** One cell counted live: Spread's cells cut down to it, and the baseline its adjusted values divide by. */
export interface LiveSpreadCell {
  id: string;
  cells: SpreadCells;
  baseline: HeatBaseline | null;
}

/**
 * Counts a Spread cell live, with its group's records there too when the heat map shares by group.
 * @returns Null with no Spread loaded or no such cell.
 */
export async function loadLiveSpreadCell(id: string): Promise<LiveSpreadCell | null> {
  const loaded = $loadedSpreadCells.get();
  const filter = $analyseFilter.get();
  const hex = loaded?.hexes.get(id);
  const geometry = hex && geometryOf(hex);
  if (!loaded || !filter || !geometry) return null;
  const { year: _years, ...species } = filter;
  const baseline = $spreadHeatBaseline.get() ?? null;
  const group = $analyseGroup.get();
  const groupFilter = baseline?.property === 'share' && group ? { ...species, taxonKey: group.key } : null;
  const [counts, groupCounts] = await Promise.all([
    cellRecordsByYear(species, geometry.wkt),
    groupFilter && cellRecordsByYear(groupFilter, geometry.wkt),
  ]);
  return { id, cells: cellAlone(loaded, id, counts), baseline: liveBaseline(baseline, groupCounts) };
}

/** Spread's cells cut down to one, its records by year from `counts`. */
function cellAlone(loaded: SpreadCells, id: string, counts: ReadonlyMap<number, number>): SpreadCells {
  const { before, byYear } = totalsOver(counts, loaded);
  const countsBefore = new Map([[id, before]]);
  const countsByYear = new Map([...byYear].map(([year, count]) => [year, new Map([[id, count]])]));
  const first = Math.min(...byYear.keys());
  const found = firstYears(countsBefore, countsByYear, first, $analyseMinRecords.get());
  return { ...loaded, countsBefore, countsByYear, firstYears: found };
}

/** The map's baseline with the group's estimated records in the cell swapped for live counts. */
function liveBaseline(baseline: HeatBaseline | null, groupCounts: ReadonlyMap<number, number> | null) {
  if (baseline?.property !== 'share' || !groupCounts) return baseline;
  return { ...baseline, at: (year: number) => groupCounts.get(year) ?? 0 };
}

/**
 * What the cell's tip says about the year on the map, in the properties the map's own cells carry: its first year,
 * or on the heat map its records (or share or rate).
 */
export function liveTipProperties({ id, cells, baseline }: LiveSpreadCell): Record<string, unknown> {
  // Null when the live counts never reach the minimum, which the tip says.
  if (!$spreadHeat.get()) return { firstYear: cells.firstYears.get(id) ?? null };
  const year = $spreadYear.get();
  const isYearOnly = $spreadYearOnly.get();
  const [adjusted] = heatCollection(cells, year, isYearOnly, baseline).features;
  // With nothing to divide by, the cell's plain records.
  const [plain] = heatCollection(cells, year, isYearOnly).features;
  return adjusted?.properties ?? plain?.properties ?? { total: 0 };
}

/** The cell's change in records on the year before; null counting each year alone in the range's first year. */
export const liveChange = ({ id, cells }: LiveSpreadCell) =>
  spreadCellChange(cells, id, $spreadYear.get(), $spreadYearOnly.get());

/** The cell's records each year of Spread's range, as the map counts them. */
export const liveSeries = ({ id, cells }: LiveSpreadCell) =>
  cellSeries(cells, id, $spreadRange.get(), $spreadYearOnly.get());

/**
 * Live counts for whatever Spread cell is hovered, once the pointer rests on it: `hover` (re)starts the wait for a new
 * cell and `cancel` drops it; `onCell` hears only about the cell still hovered when its counts arrive.
 */
export function createSpreadCellCounter(onCell: (cell: LiveSpreadCell) => void) {
  let current: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(timer);
    current = null;
  };
  return {
    hover(id: string) {
      if (current === id) return;
      cancel();
      current = id;
      timer = setTimeout(() => {
        loadLiveSpreadCell(id).then(
          (cell) => cell && current === id && onCell(cell),
          () => undefined, // The estimate stays up.
        );
      }, HOVER_DELAY_MS);
    },
    cancel,
  };
}
