/** The hexes' outlines, worked out from their H3 ids. */
import { cellToBoundary, cellToLatLng } from 'h3-js';

/** H3 cells have up to 10 corners, where a pentagon or an edge of the grid's faces adds some. */
const MOST_CORNERS = 10;
/** Each hex's centre is a corner of all its triangles. */
const MOST_POINTS = MOST_CORNERS + 1;
const CORNER_NUMBERS = 4;
const TRIANGLE = 3;

/** Triangles for a custom map layer: each corner holds its place, then its hex's centre, in Mercator units. */
export interface HexShapes {
  corners: Float32Array;
  /** Which hex each corner belongs to. */
  owners: Uint32Array;
  triangles: Uint32Array;
}

/** A point in Mercator units. */
type MercatorPoint = [number, number];

/**
 * A place in Mercator units: 0 to 1 across the world, and past both ends of that beyond 85° north and south, where a
 * flat map stops but the globe goes on. No H3 cell has a corner or centre at a pole itself, which is infinitely far.
 */
function mercator([lat, lng]: readonly [number, number]): MercatorPoint {
  const radians = (lat * Math.PI) / 180;
  return [(lng + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2];
}

/** A cell's centre and corners. Across the antimeridian, the corners stay on the centre's side. */
export function outlineOf(cell: string): { centre: MercatorPoint; corners: MercatorPoint[] } {
  const centre = mercator(cellToLatLng(cell));
  const corners = cellToBoundary(cell).map((place): MercatorPoint => {
    const [cornerX, cornerY] = mercator(place);
    return [cornerX + Math.round(centre[0] - cornerX), cornerY];
  });
  return { centre, corners };
}

/** Every cell as a fan of triangles around its centre, so that how far a pixel is from the edge can be read off. */
export function shapesOf(cells: readonly string[]): HexShapes {
  const corners = new Float32Array(cells.length * MOST_POINTS * CORNER_NUMBERS);
  const owners = new Uint32Array(cells.length * MOST_POINTS);
  const triangles = new Uint32Array(cells.length * MOST_CORNERS * TRIANGLE);
  let cornerCount = 0;
  let triangleNumbers = 0;
  cells.forEach((cell, owner) => {
    const outline = outlineOf(cell);
    const centre = cornerCount;
    corners.set([...outline.centre, ...outline.centre], centre * CORNER_NUMBERS);
    owners[cornerCount++] = owner;
    for (const corner of outline.corners) {
      corners.set([...corner, ...outline.centre], cornerCount * CORNER_NUMBERS);
      owners[cornerCount++] = owner;
    }
    for (let corner = centre + 1; corner < cornerCount; corner++) {
      const next = corner + 1 < cornerCount ? corner + 1 : centre + 1;
      triangles.set([centre, corner, next], triangleNumbers);
      triangleNumbers += TRIANGLE;
    }
  });
  return {
    corners: corners.slice(0, cornerCount * CORNER_NUMBERS),
    owners: owners.slice(0, cornerCount),
    triangles: triangles.slice(0, triangleNumbers),
  };
}
