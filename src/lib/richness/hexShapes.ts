/** The hexes' neighbours and outlines, worked out from their H3 ids. */
import { cellToBoundary, cellToLatLng, gridDiskDistances } from 'h3-js';

/** The cell itself, its 6 neighbours and the 12 around those. */
export const AROUND = 19;
/** Where each ring starts among a cell's `AROUND` places; a pentagon's shorter rings leave gaps. */
const RING_STARTS = [0, 1, 7];
const RINGS = 2;
/** H3 cells have up to 10 corners, where a pentagon or an edge of the grid's faces adds some. */
const MOST_CORNERS = 10;
const CORNER_NUMBERS = 4;
const TRIANGLE = 3;
/** Web Mercator stops here. */
const MOST_LATITUDE = 85;

/** Triangles for a custom map layer: each corner holds its place, then its hex's centre, in Mercator units. */
export interface HexShapes {
  corners: Float32Array;
  /** Which hex each corner belongs to. */
  owners: Uint32Array;
  triangles: Uint32Array;
}

/**
 * The cells around each cell, by their place in the list.
 * @returns `AROUND` numbers for each cell: itself, the inner ring, then the outer; -1 where there is none.
 */
export function neighboursOf(cells: readonly string[]): Int32Array {
  const places = new Map(cells.map((cell, place) => [cell, place]));
  const near = new Int32Array(cells.length * AROUND).fill(-1);
  cells.forEach((cell, index) => {
    gridDiskDistances(cell, RINGS).forEach((ring, distance) => {
      const start = index * AROUND + RING_STARTS[distance]!;
      ring.forEach((other, slot) => (near[start + slot] = places.get(other) ?? -1));
    });
  });
  return near;
}

/** Each cell's centre as latitude then longitude. */
export function centresOf(cells: readonly string[]): Float32Array {
  return Float32Array.from(cells.flatMap((cell) => cellToLatLng(cell)));
}

/** A place in Mercator units, 0 to 1 across the world. */
function mercator([lat, lng]: readonly [number, number]): [number, number] {
  const radians = (Math.max(-MOST_LATITUDE, Math.min(MOST_LATITUDE, lat)) * Math.PI) / 180;
  return [(lng + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2];
}

/** Every cell as a fan of triangles. */
export function shapesOf(cells: readonly string[]): HexShapes {
  const corners = new Float32Array(cells.length * MOST_CORNERS * CORNER_NUMBERS);
  const owners = new Uint32Array(cells.length * MOST_CORNERS);
  const triangles = new Uint32Array(cells.length * (MOST_CORNERS - 2) * TRIANGLE);
  let cornerCount = 0;
  let triangleNumbers = 0;
  cells.forEach((cell, owner) => {
    const [middleX, middleY] = mercator(cellToLatLng(cell));
    const first = cornerCount;
    for (const place of cellToBoundary(cell)) {
      const [cornerX, cornerY] = mercator(place);
      // A cell across the antimeridian keeps its corners on its centre's side.
      const nearX = cornerX + Math.round(middleX - cornerX);
      corners.set([nearX, cornerY, middleX, middleY], cornerCount * CORNER_NUMBERS);
      owners[cornerCount++] = owner;
    }
    for (let corner = first + 1; corner + 1 < cornerCount; corner++) {
      triangles.set([first, corner, corner + 1], triangleNumbers);
      triangleNumbers += TRIANGLE;
    }
  });
  return {
    corners: corners.slice(0, cornerCount * CORNER_NUMBERS),
    owners: owners.slice(0, cornerCount),
    triangles: triangles.slice(0, triangleNumbers),
  };
}
