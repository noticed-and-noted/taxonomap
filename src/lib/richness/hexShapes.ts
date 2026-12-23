/** The hexes' outlines, worked out from their H3 ids. */
import { cellToBoundary, cellToLatLng } from 'h3-js';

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
