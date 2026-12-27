/**
 * The square of the map a dot stands for, as `scripts/dots/bake.py` divides it: 256 across a tile, or on the finest
 * tiles one place. Its records are those GBIF has inside it.
 */
import { polygonToWkt, type LngLat } from '~/lib/gbif/params';
import type { HexGeometry } from '~/stores/map-messages';
import { showsEveryPlace } from './dotScale';
import { MAX_LEVEL } from './occGrid';

/** A dot as the URL and the panel know it: a point in its square, and its tile's zoom. */
export type DotPoint = readonly [lng: number, lat: number, tileZoom: number];

const SQUARES_PER_TILE_BITS = 8;
/** The finest tiles' places: 2^26 across the world. */
const PLACE_BITS = 26;
/** About 1 cm, as a place is about 40 cm across. */
const DECIMALS = 7;
/** A share of a square: a dot at its square's very edge must not round into the next. */
const EDGE_SHARE = 1e-3;
const FULL_TURN = 360;
const HALF_TURN = 180;

const lngOf = (across: number) => across * FULL_TURN - HALF_TURN;
const latOf = (down: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * down))) * HALF_TURN) / Math.PI;
const acrossOf = (lng: number) => (lng + HALF_TURN) / FULL_TURN;
const downOf = (lat: number) => 0.5 - Math.asinh(Math.tan((lat * Math.PI) / HALF_TURN)) / (2 * Math.PI);
const rounded = (degrees: number) => Number(degrees.toFixed(DECIMALS));

/**
 * The square a dot is in, to select it.
 * @returns Its middle, for the URL, and its outline, for GBIF.
 */
export function dotSquare([lng, lat, tileZoom]: DotPoint, records = 0): { point: DotPoint; geometry: HexGeometry } {
  const squares = 2 ** (showsEveryPlace(tileZoom) ? PLACE_BITS : tileZoom + SQUARES_PER_TILE_BITS);
  const column = Math.floor(acrossOf(lng) * squares + EDGE_SHARE);
  const row = Math.floor(downOf(lat) * squares + EDGE_SHARE);
  const cornerAt = (right: number, below: number): LngLat => [
    lngOf((column + right) / squares),
    latOf((row + below) / squares),
  ];
  const ring = [cornerAt(0, 0), cornerAt(0, 1), cornerAt(1, 1), cornerAt(1, 0)] as [number, number][];
  const [middleLng, middleLat] = cornerAt(0.5, 0.5);
  return {
    point: [rounded(middleLng), rounded(middleLat), tileZoom],
    // Finer than any hexagon the stats rate, so they rate the one around it.
    geometry: { ring, wkt: polygonToWkt(ring, DECIMALS), level: MAX_LEVEL, tileTotal: records },
  };
}
