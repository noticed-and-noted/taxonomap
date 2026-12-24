/** Reads Natural Earth's land (from the world-atlas package) into a grid of land and sea, and its coast into lines. */
import { readFile } from 'node:fs/promises';

type Position = [number, number];

interface LandTopology {
  transform: { scale: Position; translate: Position };
  arcs: Position[][];
  objects: { land: { geometries: { arcs: number[][][] }[] } };
}

/** Rows and columns of the land grid, a quarter of a degree each. */
export const RASTER_STEP = 0.25;
export const RASTER_WIDTH = 360 / RASTER_STEP;
export const RASTER_HEIGHT = 180 / RASTER_STEP;

/** The map's edges, where land that crosses the date line or meets the South Pole is cut rather than ends. */
const DATE_LINE = 179.9;
const POLE = -89;

/** Every arc in degrees: they are stored as steps on a grid. */
function arcsInDegrees({ arcs, transform }: LandTopology): Position[][] {
  const { scale, translate } = transform;
  return arcs.map((arc) => {
    let [across, up] = [0, 0];
    return arc.map(([stepAcross, stepUp]): Position => {
      across += stepAcross;
      up += stepUp;
      return [across * scale[0] + translate[0], up * scale[1] + translate[1]];
    });
  });
}

/** Every ring of the land, in degrees. */
export async function landRings(file: string): Promise<Position[][]> {
  const topology = JSON.parse(await readFile(file, 'utf8')) as LandTopology;
  const arcs = arcsInDegrees(topology);
  // A negative number is an arc followed backwards.
  const arcPoints = (index: number) => (index < 0 ? arcs[~index]!.toReversed() : arcs[index]!);
  return topology.objects.land.geometries
    .flatMap((geometry) => geometry.arcs)
    .flatMap((polygon) => polygon.map((ring) => ring.flatMap(arcPoints)));
}

/** Where a row at `lat` crosses the rings, from west to east. */
function crossings(rings: readonly Position[][], lat: number): number[] {
  const found: number[] = [];
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index++) {
      const [from, to] = [ring[index]!, ring[(index + 1) % ring.length]!];
      if (from[1] > lat === to[1] > lat) continue;
      found.push(from[0] + ((lat - from[1]) / (to[1] - from[1])) * (to[0] - from[0]));
    }
  }
  return found.toSorted((left, right) => left - right);
}

/** A grid of the world from the north-west, 1 for land. */
export function rasterise(rings: readonly Position[][]): Uint8Array {
  const raster = new Uint8Array(RASTER_WIDTH * RASTER_HEIGHT);
  for (let row = 0; row < RASTER_HEIGHT; row++) {
    const edges = crossings(rings, 90 - (row + 0.5) * RASTER_STEP);
    for (let pair = 0; pair + 1 < edges.length; pair += 2) {
      const first = Math.max(0, Math.ceil((edges[pair]! + 180) / RASTER_STEP - 0.5));
      const last = Math.min(RASTER_WIDTH - 1, Math.floor((edges[pair + 1]! + 180) / RASTER_STEP - 0.5));
      if (last >= first) raster.fill(1, row * RASTER_WIDTH + first, row * RASTER_WIDTH + last + 1);
    }
  }
  return raster;
}

/** The coast as lines, each a flat list of steps in tenths of a degree, leaving out the map's own edges. */
export function coastLines(rings: readonly Position[][]): number[][] {
  const isEdge = ([lng, lat]: Position) => Math.abs(lng) > DATE_LINE || lat < POLE;
  return rings.flatMap((ring) => {
    const lines: Position[][] = [[]];
    for (const point of ring) {
      if (isEdge(point)) lines.push([]);
      else lines.at(-1)!.push(point);
    }
    return lines.filter((line) => line.length > 1).map(packLine);
  });
}

/** A line as steps in tenths of a degree, dropping points that don't move. */
function packLine(line: readonly Position[]): number[] {
  let last: Position = [0, 0];
  return line.flatMap(([lng, lat], index) => {
    const point: Position = [Math.round(lng * 10), Math.round(lat * 10)];
    const step = [point[0] - last[0], point[1] - last[1]];
    last = point;
    return index > 0 && step[0] === 0 && step[1] === 0 ? [] : step;
  });
}
