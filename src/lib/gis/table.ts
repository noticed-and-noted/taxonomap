/** The table of hexagons: its rows, and the order a column puts them in. */
import type { LngLat } from '~/lib/gbif/params';
import { centreOf, type GridHex } from '~/lib/richness/hexGrid';
import { RECORDING_STEPS, type RecordingStep } from '~/lib/richness/steps';
import type { Coverage } from './loadCoverage';

/** A hexagon's row. */
export interface HexRow {
  hex: GridHex;
  /** Its step for each of the table's groups. */
  steps: RecordingStep[];
  records: number;
  /** How much of it is land, in percent. */
  land: number;
}

/** The columns to order by; a group's by its place among them. */
export type HexColumn = 'place' | 'records' | 'land' | number;

export interface HexSort {
  column: HexColumn;
  isDescending: boolean;
}

/** The rows for some hexagons, whose records are the first group's of all life among `groups`, else the first's. */
export function hexRows({ hexes, landOf, groups }: Coverage, shownGroups: number): HexRow[] {
  const allLife = groups.find(({ reference }) => reference === null) ?? groups[0]!;
  return hexes.map((hex) => ({
    hex,
    steps: groups.slice(0, shownGroups).map(({ ratings }) => ratings(hex).step),
    records: allLife.ratings(hex).records,
    land: landOf(hex),
  }));
}

const byText = new Intl.Collator('en', { numeric: true });

/**
 * The rows in a column's order; ones that tie go by records, the fewest first. Ones with too few records to rate come
 * last whichever way a group's column goes.
 * @param nameOf What a place is called, for ordering by it.
 */
export function sortHexRows(rows: readonly HexRow[], sort: HexSort, nameOf: (place: LngLat) => string): HexRow[] {
  const { column } = sort;
  const direction = sort.isDescending ? -1 : 1;
  if (column === 'place') {
    const named = rows.map((row) => ({ row, name: nameOf(centreOf(row.hex)) }));
    return named.sort((left, right) => byText.compare(left.name, right.name) * direction).map(({ row }) => row);
  }
  const isUnrated = (row: HexRow) => typeof column === 'number' && row.steps[column] === RECORDING_STEPS.unknown;
  const valueOf = (row: HexRow) => (typeof column === 'number' ? row.steps[column]! : row[column]);
  return [...rows].sort(
    (left, right) =>
      Number(isUnrated(left)) - Number(isUnrated(right)) ||
      (valueOf(left) - valueOf(right)) * direction ||
      left.records - right.records,
  );
}
