/**
 * A Year Zero species' hexagons and the year each was first recorded. They are prepared ahead by `pnpm year-zero` and
 * served as small static files, so a round asks GBIF for nothing.
 */
import { rowLatitude, type LngLat } from '~/lib/map/occGrid';

/** Units across a tile that cell centres are stored in, as GBIF's own tiles use. */
export const TILE_UNITS = 4096;
/** GBIF's hexagons repeat this many times across a tile, each column three quarters of a hexagon from the last. */
const COLUMNS_PER_TILE = 29;
/** A hexagon's centre to its corners, in tile units. */
const CORNER_UNITS = TILE_UNITS / COLUMNS_PER_TILE / 1.5;
/** A hexagon's centre to its flat top and bottom, in tile units. */
const EDGE_UNITS = (CORNER_UNITS * Math.sqrt(3)) / 2;
/** The corners of a flat-topped hexagon from its centre, the first repeated to close the ring. */
const CORNER_OFFSETS = [
  [CORNER_UNITS, 0],
  [CORNER_UNITS / 2, EDGE_UNITS],
  [-CORNER_UNITS / 2, EDGE_UNITS],
  [-CORNER_UNITS, 0],
  [-CORNER_UNITS / 2, -EDGE_UNITS],
  [CORNER_UNITS / 2, -EDGE_UNITS],
  [CORNER_UNITS, 0],
] as const;

/** A species' file: its cells' centres (across, down, across, down…) under the year each was first recorded. */
export interface SpreadFile {
  level: number;
  years: Readonly<Record<string, readonly number[]>>;
}

/** One hexagon and the year it was first recorded. */
export interface SpreadCell {
  id: string;
  firstYear: number;
  geometry: GeoJSON.Polygon;
}

/** The hexagon round a centre given in tile units from the world's top-left corner. */
function hexagonAt(across: number, down: number, level: number): GeoJSON.Polygon {
  const tileCount = 2 ** level;
  const ring = CORNER_OFFSETS.map(([right, below]): LngLat => {
    const lng = ((across + right) / TILE_UNITS / tileCount) * 360 - 180;
    return [lng, rowLatitude((down + below) / TILE_UNITS, tileCount)];
  });
  return { type: 'Polygon', coordinates: [ring] };
}

/** A file's cells, ready to draw. */
export function unpackCells({ level, years }: SpreadFile): SpreadCell[] {
  return Object.entries(years).flatMap(([year, centres]) =>
    Array.from({ length: centres.length / 2 }, (_unused, index) => {
      const [across, down] = [centres[index * 2]!, centres[index * 2 + 1]!];
      return { id: `${across}/${down}`, firstYear: Number(year), geometry: hexagonAt(across, down, level) };
    }),
  );
}

/**
 * Loads a species' cells.
 * @param id The puzzle's id, which names its file.
 * @throws When the file can't be loaded.
 */
export async function loadSpread(id: string): Promise<SpreadCell[]> {
  const response = await fetch(`/data/year-zero/${id}.json`);
  if (!response.ok) throw new Error(`Year Zero data failed (${response.status})`);
  return unpackCells((await response.json()) as SpreadFile);
}

/** The cells recorded by a year, marked for Spread's own colours: new that year, or from before it. */
export function cellsUpTo(cells: readonly SpreadCell[], year: number): GeoJSON.FeatureCollection {
  const features = cells
    .filter((cell) => cell.firstYear <= year)
    .map(({ id, firstYear, geometry }): GeoJSON.Feature => {
      return { type: 'Feature', properties: { id, state: firstYear === year ? 'new' : 'before' }, geometry };
    });
  return { type: 'FeatureCollection', features };
}

/** How many cells were recorded by a year. */
export const countUpTo = (cells: readonly SpreadCell[], year: number): number =>
  cells.filter((cell) => cell.firstYear <= year).length;
