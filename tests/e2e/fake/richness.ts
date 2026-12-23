/** Small richness maps for the journeys: a patch of hexes in the middle of the first view and another around
 * London, where journeys pick a cell, and one over the North Pole, at every hex size. */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getBaseCellNumber, gridDisk, latLngToCell } from 'h3-js';
import { placeOf } from '../../../src/lib/richness/hexPlaces.ts';
import { GROUPS, INDEX, packFile, type PackedHex } from '../../unit/helpers/group-maps.ts';

const CENTRES = [
  [48, 5],
  [51.5, -0.12],
  [90, 0],
] as const;
const RINGS = 6;
const LEVELS = [2, 3, 4, 5];
const FIRST_TILED_LEVEL = 4;
const ALL_LIFE = 0;
const BIRDS = 3;

const hexOf = (place: number, richness: number): PackedHex => ({
  place,
  richness,
  found: Math.round(richness * 0.8),
  records: 90,
  coverage: 171,
  firmness: 3,
});

/** Writes one hex size's files. Returns the first group in each, by tile. */
async function writeLevel(folder: string, level: number): Promise<Record<string, number[]>> {
  await mkdir(join(folder, String(level)), { recursive: true });
  const cells = [...new Set(CENTRES.flatMap(([lat, lng]) => gridDisk(latLngToCell(lat, lng, level), RINGS)))];
  const tileOf = (cell: string) => (level < FIRST_TILED_LEVEL ? 0 : getBaseCellNumber(cell));
  const tiles = [...new Set(cells.map(tileOf))];
  for (const tile of tiles) {
    const places = cells
      .filter((cell) => tileOf(cell) === tile)
      .map((cell) => placeOf(cell, level) - tile * 7 ** level);
    places.sort((left, right) => left - right);
    const mapOf = (richness: number) => places.map((place) => hexOf(place, richness));
    const packed = packFile({ [ALL_LIFE]: mapOf(300), [BIRDS]: mapOf(150) });
    await writeFile(join(folder, String(level), `${tile}-0.bin`), packed);
    await writeFile(join(folder, String(level), `${tile}-main.bin`), packed);
  }
  return Object.fromEntries(tiles.map((tile) => [tile, [ALL_LIFE]]));
}

/** Writes the maps `integrations/richness-data.ts` adds to the build. */
export async function writeRichness(output: string): Promise<void> {
  const folder = join(output, INDEX.version);
  const files = Object.fromEntries(
    await Promise.all(LEVELS.map(async (level) => [level, await writeLevel(folder, level)] as const)),
  );
  await writeFile(join(folder, 'groups.json'), JSON.stringify(GROUPS));
  await writeFile(join(output, 'index.json'), JSON.stringify({ ...INDEX, files }));
}
