/** How the coastline is packed: `scripts/gis-land.ts` writes it and `coast.ts` reads it. */
import type { LngLat } from '~/lib/gbif/params';

/** Places are kept to a thousandth of a degree, about 100 m. */
const STEPS_PER_DEGREE = 1000;
/** Each byte holds seven bits of a number; its eighth says that more follow. */
const BITS = 7;
const MORE = 0x80;
const LOW_BITS = 0x7f;

/** Packs lines as a run of whole numbers: how many lines, then each one's length and the steps between its places. */
export function encodeLines(lines: readonly (readonly LngLat[])[]): Uint8Array {
  const bytes: number[] = [];
  function write(number: number) {
    let left = number;
    for (; left > LOW_BITS; left = left >>> BITS) bytes.push((left & LOW_BITS) | MORE);
    bytes.push(left);
  }
  // Small steps either way become small numbers: 0, -1, 1, -2 are 0, 1, 2, 3.
  const writeStep = (step: number) => write((step << 1) ^ (step >> 31));

  write(lines.length);
  for (const line of lines) {
    write(line.length);
    let [lastLng, lastLat] = [0, 0];
    for (const place of line) {
      const [lng, lat] = place.map((degrees) => Math.round(degrees * STEPS_PER_DEGREE)) as [number, number];
      writeStep(lng - lastLng);
      writeStep(lat - lastLat);
      [lastLng, lastLat] = [lng, lat];
    }
  }
  return Uint8Array.from(bytes);
}

/** Reads what `encodeLines` packed. */
export function decodeLines(bytes: Uint8Array): [number, number][][] {
  let at = 0;
  function read(): number {
    let [number, shift] = [0, 0];
    for (; bytes[at]! & MORE; shift += BITS) number |= (bytes[at++]! & LOW_BITS) << shift;
    return (number | (bytes[at++]! << shift)) >>> 0;
  }
  function readStep(): number {
    const coded = read();
    return (coded >>> 1) ^ -(coded & 1);
  }

  return Array.from({ length: read() }, () => {
    let [lng, lat] = [0, 0];
    return Array.from({ length: read() }, (): [number, number] => {
      lng += readStep();
      lat += readStep();
      return [lng / STEPS_PER_DEGREE, lat / STEPS_PER_DEGREE];
    });
  });
}
