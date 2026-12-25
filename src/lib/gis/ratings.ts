/** How well recorded many hexagons are at once, for the panel's bars and the table: the baked maps, read on the page. */
import { hexIndex } from '~/lib/richness/groupHexes';
import {
  fileOf,
  mainFileOf,
  readHexes,
  type GroupIndex,
  type HexLevel,
  type TileHexes,
} from '~/lib/richness/groupMaps';
import { tileOf, tileSize, type GridHex } from '~/lib/richness/hexGrid';
import { RECORDING_STEPS, recordingStep, type RecordingStep } from '~/lib/richness/steps';

/** What the maps say of a group in a hexagon. */
export interface HexRating {
  step: RecordingStep;
  /** Records since 1990, to the nearest few percent. */
  records: number;
}

/** A group's ratings by hexagon; one the maps leave out has nothing recorded. */
export type GroupRatings = (hex: GridHex) => HexRating;

/** Where a group's hexagons are in a tile. */
interface GroupTile {
  level: HexLevel;
  tile: number;
  group: number;
}

const NOT_RECORDED: HexRating = { step: RECORDING_STEPS.unknown, records: 0 };
/** Files and unpacked groups kept: more than a selection's tiles take for every group. */
const MOST_KEPT = 400;

/** Answers kept by key, the oldest dropped; a failed one is forgotten, so the next call tries again. */
function createCache<Value>() {
  const held = new Map<string, Promise<Value>>();

  return (key: string, load: () => Promise<Value>): Promise<Value> => {
    const known = held.get(key);
    if (known) return known;
    if (held.size >= MOST_KEPT) held.delete(held.keys().next().value!);
    const pending = load().catch((failure: unknown) => {
      held.delete(key);
      throw failure;
    });
    held.set(key, pending);
    return pending;
  };
}

const fileCache = createCache<ArrayBuffer>();
const groupCache = createCache<TileHexes | undefined>();

async function fetchFile(path: string): Promise<ArrayBuffer> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Richness data: ${path} answered ${response.status}`);
  return response.arrayBuffer();
}

/** A group's hexagons in a tile; none where the tile has no file or the file no such group. */
async function loadTile(index: GroupIndex, { level, tile, group }: GroupTile): Promise<TileHexes | undefined> {
  const isMain = Object.values(index.main).includes(group);
  const path = isMain ? mainFileOf(index, level, tile) : fileOf(index, level, tile, group);
  if (!path) return undefined;
  return groupCache(`${path} ${group}`, async () => readHexes(await fileCache(path, () => fetchFile(path)), group));
}

function ratingOf(hexes: TileHexes, place: number): HexRating {
  const row = hexIndex(hexes.places, place);
  if (row < 0) return NOT_RECORDED;
  const step = recordingStep(hexes.found[row]!, hexes.richness[row]!, hexes.firmness[row]!);
  return { step, records: Math.round(hexes.records[row]!) };
}

/**
 * Loads a group's ratings for some hexagons.
 * @returns Looks one of them up.
 * @throws Error when the maps can't be loaded.
 */
export async function loadRatings(index: GroupIndex, group: number, hexes: readonly GridHex[]): Promise<GroupRatings> {
  const wanted = new Map(hexes.map((hex) => [`${hex.level} ${tileOf(hex)}`, { level: hex.level, tile: tileOf(hex) }]));
  const tiles = new Map<string, TileHexes | undefined>();
  await Promise.all([...wanted].map(async ([key, tile]) => tiles.set(key, await loadTile(index, { ...tile, group }))));
  return (hex) => {
    const tile = tiles.get(`${hex.level} ${tileOf(hex)}`);
    return tile ? ratingOf(tile, hex.place % tileSize(hex.level)) : NOT_RECORDED;
  };
}
