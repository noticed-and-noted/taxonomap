/** Puts together what the map draws for a species group: its hexes in every tile in view, their shapes and numbers. */
import { cellAt } from './hexPlaces';
import { shapesOf, type HexShapes } from './hexShapes';
import { fileOf, readHexes, tileStart, type GroupIndex, type HexLevel, type TileHexes } from './groupMaps';
import { recordingStep } from './steps';

/** Likely species, step on the recording scale, records and one unused: the numbers hexValueLayer.ts draws from. */
export const VALUES_PER_HEX = 4;

/** A group at one hex size in some tiles. */
export interface GroupView {
  group: number;
  level: HexLevel;
  tiles: readonly number[];
}

/** The hexes to draw. */
export interface GroupHexes {
  cells: string[];
  shapes: HexShapes;
  /** `VALUES_PER_HEX` for each hex; the likely species are -1 where they can't be told. */
  values: Float32Array;
  found: Uint32Array;
}

/** One tile's hexes and how many places come before them. */
interface PlacedTile {
  start: number;
  hexes: TileHexes;
}

async function readTile(index: GroupIndex, { group, level }: GroupView, tile: number): Promise<PlacedTile | undefined> {
  const path = fileOf(index, level, tile, group);
  if (!path) return undefined;
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Richness data: ${path} answered ${response.status}`);
  const hexes = await readHexes(await response.arrayBuffer(), group);
  return hexes && { start: tileStart(tile, level), hexes };
}

function valuesOf({ richness, found, firmness, records }: TileHexes): Float32Array {
  const values = new Float32Array(richness.length * VALUES_PER_HEX);
  richness.forEach((species, hex) => {
    const step = recordingStep(found[hex]!, species, firmness[hex]!);
    values.set([species || -1, step, records[hex]!, 0], hex * VALUES_PER_HEX);
  });
  return values;
}

/** Loads a group's hexes in every tile asked for. */
export async function loadGroupHexes(index: GroupIndex, view: GroupView): Promise<GroupHexes> {
  const loaded = await Promise.all(view.tiles.map((tile) => readTile(index, view, tile)));
  const tiles = loaded.filter((tile) => tile !== undefined);
  const cells = tiles.flatMap(({ start, hexes }) =>
    Array.from(hexes.places, (place) => cellAt(start + place, view.level)),
  );
  const values = new Float32Array(cells.length * VALUES_PER_HEX);
  const found = new Uint32Array(cells.length);
  let first = 0;
  for (const { hexes } of tiles) {
    values.set(valuesOf(hexes), first * VALUES_PER_HEX);
    found.set(hexes.found, first);
    first += hexes.places.length;
  }
  return { cells, shapes: shapesOf(cells), values, found };
}
