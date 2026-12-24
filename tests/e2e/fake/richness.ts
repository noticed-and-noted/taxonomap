/** Small richness maps for the journeys: a patch of hexes in the middle of the first view and another around
 * London, where journeys pick a cell, one at the grid's northern end and one across the antimeridian, at every hex size. */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { HEX_LEVELS, type HexLevel } from '../../../src/lib/richness/groupMaps.ts';
import { hexAt, hexesAround, tileOf, tileSize, type GridHex } from '../../../src/lib/richness/hexGrid.ts';
import { GROUPS, INDEX, packFile, type PackedHex } from '../../unit/helpers/group-maps.ts';

const CENTRES = [
  [5, 48],
  [-0.12, 51.5],
  [0, 84.5],
  [180, 52.5],
] as const;
const RINGS = 6;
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

/** The places of the hexes within so many steps of one. */
function placesAround(centre: GridHex, rings: number): Set<number> {
  const places = new Set([centre.place]);
  for (let ring = 0; ring < rings; ring++) {
    for (const place of [...places]) hexesAround({ ...centre, place }).forEach((hex) => places.add(hex.place));
  }
  return places;
}

/** Writes one hex size's files. Returns the first group in each, by tile. */
async function writeLevel(folder: string, level: HexLevel): Promise<Record<string, number[]>> {
  await mkdir(join(folder, String(level)), { recursive: true });
  const all = new Set(CENTRES.flatMap((centre) => [...placesAround(hexAt(centre, level)!, RINGS)]));
  const byTile = Map.groupBy(
    [...all].sort((left, right) => left - right),
    (place) => tileOf({ place, level }),
  );
  for (const [tile, held] of byTile) {
    const places = held.map((place) => place % tileSize(level));
    const mapOf = (richness: number) => places.map((place) => hexOf(place, richness));
    const packed = packFile({ [ALL_LIFE]: mapOf(300), [BIRDS]: mapOf(150) });
    await writeFile(join(folder, String(level), `${tile}-0.bin`), packed);
    await writeFile(join(folder, String(level), `${tile}-main.bin`), packed);
  }
  return Object.fromEntries([...byTile.keys()].map((tile) => [tile, [ALL_LIFE]]));
}

/** Writes the maps `integrations/richness-data.ts` adds to the build. */
export async function writeRichness(output: string): Promise<void> {
  const folder = join(output, INDEX.version);
  const files = Object.fromEntries(
    await Promise.all(HEX_LEVELS.map(async (level) => [level, await writeLevel(folder, level)] as const)),
  );
  await writeFile(join(folder, 'groups.json'), JSON.stringify(GROUPS));
  await writeFile(join(output, 'index.json'), JSON.stringify({ ...INDEX, files }));
}
