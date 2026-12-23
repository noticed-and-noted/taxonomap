/** The hexes' outlines as triangles for a custom map layer. */
import type { HexLevel } from './groupMaps';
import { outlineOf } from './hexGrid';

const CORNERS = 6;
/** Each hex's centre is a corner of all its triangles. */
const POINTS = CORNERS + 1;
const CORNER_NUMBERS = 4;
const TRIANGLE = 3;

/** Triangles for a custom map layer: each corner holds its place, then its hex's centre, in Mercator units. */
export interface HexShapes {
  corners: Float32Array;
  /** Which hex each corner belongs to. */
  owners: Uint32Array;
  triangles: Uint32Array;
}

/** Every hex as a fan of triangles around its centre, so that how far a pixel is from the edge can be read off. */
export function shapesOf(places: Uint32Array, level: HexLevel): HexShapes {
  const corners = new Float32Array(places.length * POINTS * CORNER_NUMBERS);
  const triangles = new Uint32Array(places.length * CORNERS * TRIANGLE);
  places.forEach((place, owner) => {
    const outline = outlineOf({ place, level });
    const centre = owner * POINTS;
    [outline.centre, ...outline.corners].forEach((point, index) => {
      corners.set([...point, ...outline.centre], (centre + index) * CORNER_NUMBERS);
    });
    for (let corner = 0; corner < CORNERS; corner++) {
      const next = (corner + 1) % CORNERS;
      triangles.set([centre, centre + corner + 1, centre + next + 1], (owner * CORNERS + corner) * TRIANGLE);
    }
  });
  const owners = Uint32Array.from({ length: places.length * POINTS }, (_unused, point) => Math.floor(point / POINTS));
  return { corners, owners, triangles };
}
