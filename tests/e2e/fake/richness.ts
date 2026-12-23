/** Small richness maps for the journeys: a patch of hexes in the middle of the first view, at every hex size. */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getBaseCellNumber, gridDisk, latLngToCell } from 'h3-js';
import { GROUPS, INDEX, packFile, type PackedHex } from '../../unit/helpers/group-maps.ts';

const CENTRE = [48, 5] as const;
const RINGS = 6;
const LEVELS = [2, 3, 4, 5];
const FIRST_TILED_LEVEL = 4;
const ALL_LIFE = 0;
const BIRDS = 3;

/** A cell's place within its base cell, or in the whole world for the larger hexes: see src/lib/richness/hexPlaces.ts. */
function placeOf(cell: string, level: number): number {
  const digits = [
    ...((BigInt(`0x${cell}`) >> BigInt((15 - level) * 3)) & ((1n << BigInt(level * 3)) - 1n)).toString(8),
  ];
  const within = parseInt(digits.join(''), 7);
  return level < FIRST_TILED_LEVEL ? getBaseCellNumber(cell) * 7 ** level + within : within;
}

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
  const cells = gridDisk(latLngToCell(...CENTRE, level), RINGS);
  const tileOf = (cell: string) => (level < FIRST_TILED_LEVEL ? 0 : getBaseCellNumber(cell));
  const tiles = [...new Set(cells.map(tileOf))];
  for (const tile of tiles) {
    const places = cells.filter((cell) => tileOf(cell) === tile).map((cell) => placeOf(cell, level));
    places.sort((left, right) => left - right);
    const mapOf = (richness: number) => places.map((place) => hexOf(place, richness));
    await writeFile(
      join(folder, String(level), `${tile}-0.bin`),
      packFile({ [ALL_LIFE]: mapOf(300), [BIRDS]: mapOf(150) }),
    );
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
