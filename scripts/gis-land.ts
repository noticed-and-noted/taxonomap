/**
 * Rebuild src/data/gis: `pnpm gis-land`. From Natural Earth's 1:10m land (public domain), it writes the coastline GIS
 * mode draws and how much of each hexagon of the richness maps' grid is land. Land hardly changes, so the files are
 * kept in the repository rather than baked.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

import type { LngLat } from '~/lib/gbif/params';
import { encodeLines } from '~/lib/gis/coastLines';
import { HEX_LEVELS, type HexLevel } from '~/lib/richness/groupMaps';
import { hexesOfLevel, outlineOf, tilesOfLevel, tileSize, toMercator } from '~/lib/richness/hexGrid';

const OUTPUT_FOLDER = 'src/data/gis';
/** The world's width in pixels when it is drawn to measure land: about 60 to one of the smallest hexagons. */
const RASTER_SIZE = 14_848;
const PERCENT = 100;
/** How far the coastline may stray from Natural Earth's, in degrees: about 400 m. */
const COAST_TOLERANCE = 0.004;
/** Edges along the antimeridian and the south pole close Natural Earth's shapes and are no coast. */
const MAP_EDGE_LNG = 179.99;
const MAP_EDGE_LAT = -89.9;

type Ring = LngLat[];

/** Every outline of the land, islands and lakes' shores included. */
function landRings(): Ring[] {
  const atlas = createRequire(import.meta.url)('world-atlas/land-10m.json') as Topology<{ land: GeometryCollection }>;
  return feature(atlas, atlas.objects.land).features.flatMap(({ geometry }) => {
    if (geometry.type === 'Polygon') return geometry.coordinates as unknown as Ring[];
    return geometry.type === 'MultiPolygon' ? (geometry.coordinates.flat() as unknown as Ring[]) : [];
  });
}

/** Where every outline crosses the middle of each row of the picture. */
function crossings(rings: readonly Ring[]): number[][] {
  const rows = Array.from({ length: RASTER_SIZE }, (): number[] => []);
  for (const ring of rings) {
    const points = ring.map((place) => toMercator(place).map((part) => part * RASTER_SIZE) as [number, number]);
    points.slice(1).forEach((end, index) => addCrossings(rows, points[index]!, end));
  }
  return rows;
}

/** Adds one edge's crossings. */
function addCrossings(rows: number[][], start: [number, number], end: [number, number]): void {
  const [upper, lower] = start[1] < end[1] ? [start, end] : [end, start];
  const last = Math.min(RASTER_SIZE - 1, Math.ceil(lower[1] - 0.5) - 1);
  for (let row = Math.max(0, Math.ceil(upper[1] - 0.5)); row <= last; row++) {
    const along = (row + 0.5 - upper[1]) / (lower[1] - upper[1]);
    rows[row]!.push(upper[0] + along * (lower[0] - upper[0]));
  }
}

/** For each row, the land pixels before each column, so a run of them is counted with one subtraction. */
function landBefore(rows: readonly number[][]): Uint16Array[] {
  return rows.map((row) => {
    const isLand = new Uint8Array(RASTER_SIZE);
    const edges = row.sort((left, right) => left - right);
    for (let edge = 0; edge + 1 < edges.length; edge += 2) {
      isLand.fill(1, Math.max(0, Math.round(edges[edge]!)), Math.max(0, Math.round(edges[edge + 1]!)));
    }
    const before = new Uint16Array(RASTER_SIZE + 1);
    isLand.forEach((land, column) => (before[column + 1] = before[column]! + land));
    return before;
  });
}

/** The land pixels between two columns of a row, which may run past either side of the world. */
function landBetween(before: Uint16Array, from: number, to: number): number {
  if (from < 0) return landBetween(before, from + RASTER_SIZE, RASTER_SIZE) + landBetween(before, 0, to);
  if (to > RASTER_SIZE) return landBetween(before, from, RASTER_SIZE) + landBetween(before, 0, to - RASTER_SIZE);
  return before[to]! - before[from]!;
}

/** The share of a hexagon that is land, in whole percent. */
function landPercent(land: readonly Uint16Array[], level: HexLevel, place: number): number {
  const { centre, corners } = outlineOf({ level, place });
  const [middle, side] = [centre[0] * RASTER_SIZE, (corners[0]![0] - centre[0]) * RASTER_SIZE];
  const [top, bottom] = [corners[4]![1] * RASTER_SIZE, corners[1]![1] * RASTER_SIZE];
  const halfHeight = (bottom - top) / 2;
  let [landPixels, pixels] = [0, 0];
  for (let row = Math.round(top); row < Math.round(bottom); row++) {
    const reach = side * (1 - Math.abs(row + 0.5 - top - halfHeight) / halfHeight / 2);
    const [from, to] = [Math.round(middle - reach), Math.round(middle + reach)];
    landPixels += landBetween(land[row]!, from, to);
    pixels += to - from;
  }
  return pixels ? Math.round((landPixels / pixels) * PERCENT) : 0;
}

/** A level's land shares, a byte for each place. */
function levelLand(land: readonly Uint16Array[], level: HexLevel): Uint8Array {
  const shares = new Uint8Array(tilesOfLevel(level) * tileSize(level));
  for (const { place } of hexesOfLevel(level)) shares[place] = landPercent(land, level, place);
  return shares;
}

/** How far a place is from the straight line between two others, in degrees. */
function strayFrom(place: LngLat, start: LngLat, end: LngLat): number {
  const [across, up] = [end[0] - start[0], end[1] - start[1]];
  const length = Math.hypot(across, up);
  if (!length) return Math.hypot(place[0] - start[0], place[1] - start[1]);
  return Math.abs(across * (place[1] - start[1]) - up * (place[0] - start[0])) / length;
}

/** Drops the places a line can do without (Douglas and Peucker's method). */
function simplified(line: Ring): Ring {
  const isKept = new Uint8Array(line.length);
  isKept[0] = isKept[line.length - 1] = 1;
  const spans: [number, number][] = [[0, line.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [first, last] = span;
    let [furthest, most] = [0, COAST_TOLERANCE];
    for (let index = first + 1; index < last; index++) {
      const stray = strayFrom(line[index]!, line[first]!, line[last]!);
      if (stray > most) [furthest, most] = [index, stray];
    }
    if (!furthest) continue;
    isKept[furthest] = 1;
    spans.push([first, furthest], [furthest, last]);
  }
  return line.filter((_place, index) => isKept[index]);
}

const isOnMapEdge = ([lng, lat]: LngLat) => Math.abs(lng) > MAP_EDGE_LNG || lat < MAP_EDGE_LAT;

/** The coast as lines, broken where an outline runs along the map's edge. */
function coastLines(rings: readonly Ring[]): Ring[] {
  const lines = rings.flatMap((ring) => {
    const parts: Ring[] = [[]];
    for (const place of ring) {
      if (isOnMapEdge(place)) parts.push([]);
      else parts.at(-1)!.push(place);
    }
    return parts;
  });
  return lines.filter((line) => line.length > 1).map(simplified);
}

const rings = landRings();
const land = landBefore(crossings(rings));
await mkdir(OUTPUT_FOLDER, { recursive: true });
await writeFile(`${OUTPUT_FOLDER}/coast.bin`, deflateSync(encodeLines(coastLines(rings)), { level: 9 }));
for (const level of HEX_LEVELS) {
  await writeFile(`${OUTPUT_FOLDER}/land-${level}.bin`, deflateSync(levelLand(land, level), { level: 9 }));
}
