/**
 * Spread's cells cut to an area, so the share image's bars count only what it shows. No requests: the cells are
 * already loaded.
 */
import type { Bbox } from '~/lib/map/taxonView';
import type { HeatBaseline, PlaceCounts, SpreadCells } from './spread';

const FULL_TURN = 360;

/** The middle of a hex cell: the mean of its ring's corners (the last repeats the first). */
function centreOf(ring: readonly GeoJSON.Position[]): [number, number] {
  const corners = ring.slice(0, -1);
  const mean = (axis: number) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length;
  return [mean(0), mean(1)];
}

/** Whether a point is inside the bounds, whose east may pass 180° (or west -180°) on a flat map. */
function isInside([lng, lat]: [number, number], [west, south, east, north]: Bbox) {
  if (lat < south || lat > north) return false;
  return [lng, lng - FULL_TURN, lng + FULL_TURN].some((wrapped) => wrapped >= west && wrapped <= east);
}

/** The counts of the cells in `ids` alone. */
function countsOf(counts: PlaceCounts, ids: ReadonlySet<string>): PlaceCounts {
  return new Map([...counts].filter(([id]) => ids.has(id)));
}

/** The cells whose centres are inside `bounds`, with their first years and counts. */
export function cellsWithin(cells: SpreadCells, bounds: Bbox): SpreadCells {
  const hexes = new Map([...cells.hexes].filter(([, hex]) => isInside(centreOf(hex.geometry.coordinates[0]!), bounds)));
  const ids = new Set(hexes.keys());
  const countsByYear = new Map([...cells.countsByYear].map(([year, counts]) => [year, countsOf(counts, ids)]));
  return {
    tiles: cells.tiles,
    hexes,
    firstYears: countsOf(cells.firstYears, ids),
    countsBefore: countsOf(cells.countsBefore, ids),
    countsByYear,
  };
}

/**
 * A heat map's baseline over the cells in `ids` alone, so a share is of the group's records there. Its rate stays per
 * million of the world's records, which aren't counted cell by cell.
 */
export function baselineWithin<Baseline extends HeatBaseline | null | undefined>(
  baseline: Baseline,
  ids: Iterable<string>,
): Baseline {
  if (!baseline || baseline.property === 'rate') return baseline;
  const cellIds = [...ids];
  const totalAt = (year: number) => cellIds.reduce((sum, id) => sum + baseline.at(year, id), 0);
  return { ...baseline, totalAt };
}
