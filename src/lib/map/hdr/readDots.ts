/** Reads every dot of a baked tile for their light, which is drawn apart from the map. */
import type { VectorTile } from '@mapbox/vector-tile';

/** A tile's width in the numbers MapLibre's projection takes. */
export const TILE_UNITS = 8192;
/** Numbers for each dot: across, down, and its records as a power of two. */
export const DOT_NUMBERS = 3;

/** A tile's dots, `DOT_NUMBERS` each, the busiest last and so on top. */
export function readDots(tile: VectorTile): Float32Array<ArrayBuffer> {
  const layer = tile.layers['dots'];
  if (!layer) return new Float32Array();
  const scale = TILE_UNITS / layer.extent;
  // Dots with as many records as each other are one feature.
  const features = [...Array(layer.length).keys()].map((index) => {
    const feature = layer.feature(index);
    return { size: Math.log2(Number(feature.properties['total'])), places: feature.loadGeometry().flat() };
  });
  features.sort((left, right) => left.size - right.size);
  const count = features.reduce((sum, { places }) => sum + places.length, 0);
  const dots = new Float32Array(count * DOT_NUMBERS);
  let next = 0;
  for (const { size, places } of features) {
    for (const place of places) {
      dots.set([place.x * scale, place.y * scale, size], next);
      next += DOT_NUMBERS;
    }
  }
  return dots;
}

const MOST_LAT = 89.99;

/** Places by longitude, latitude and records as the dots of the one tile that is the whole world, past its edges at the poles. */
export function worldDots(places: readonly (readonly [lng: number, lat: number, records: number])[]) {
  const dots = places.flatMap(([lng, lat, records]) => {
    const angle = (Math.max(-MOST_LAT, Math.min(MOST_LAT, lat)) * Math.PI) / 180;
    const down = 0.5 - Math.asinh(Math.tan(angle)) / (2 * Math.PI);
    return [(lng / 360 + 0.5) * TILE_UNITS, down * TILE_UNITS, Math.log2(records)];
  });
  return Float32Array.from(dots);
}
