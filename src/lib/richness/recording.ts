/**
 * How well recorded a place is, from the baked richness maps: the species found in the hexagon around it as a share of
 * the species likely to live there. The app shows the step a hexagon falls on and the species found, and never the
 * estimate itself, which would claim more than it knows.
 */
import { cellArea, getBaseCellNumber, latLngToCell, UNITS } from 'h3-js';
import { getSpecies, type NameUsage } from '~/lib/gbif';
import { loadCatalogue } from './catalogue';
import {
  fileOf,
  loadIndex,
  mainFileOf,
  readHexes,
  tileOf,
  tileStart,
  type GroupIndex,
  type GroupTable,
  type HexLevel,
} from './groupMaps';
import { nameOf } from './groupSearch';
import { placeOf } from './hexPlaces';
import { ringNear } from './hexRing';
import { RECORDING_STEPS, recordingStep, type RecordingStep } from './steps';
import { HEX_WIDTH_KM } from './view';

/** Each hex size's mean area, smallest first. */
const HEX_SIZES: readonly { level: HexLevel; areaKm2: number }[] = [
  { level: 5, areaKm2: 253 },
  { level: 4, areaKm2: 1_770 },
  { level: 3, areaKm2: 12_393 },
  { level: 2, areaKm2: 86_801 },
];
/** The largest cell still rated, as a multiple of the largest hexagon: past it, the hexagon says little about the cell. */
const MOST_CELL_SHARE = 2;

const ALL_LIFE = 'Life';
/** English names for the main groups, in the order `bake.py` lists them. */
const MAIN_GROUP_TITLES: Readonly<Record<string, string>> = {
  Plantae: 'Plants',
  Fungi: 'Fungi',
  Mollusca: 'Molluscs',
  Insecta: 'Insects',
  Arachnida: 'Arachnids',
  Aves: 'Birds',
  Mammalia: 'Mammals',
  Reptilia: 'Reptiles',
  Amphibia: 'Amphibians',
  Teleostei: 'Bony fishes',
};
const LINEAGE_RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus'] as const;

/** What has been found of a group in the rated hexagon, and how well recorded that makes it. */
export interface GroupRating {
  /** Its place in the table of groups. */
  group: number;
  /** The group's English name. */
  title: string;
  /** Species found since 1990. */
  found: number;
  /** About how many records since 1990, whole: the maps hold them to the nearest few percent, as fractions. */
  records: number;
  step: RecordingStep;
}

/** The hexagon a rating is for. */
export interface RatedHex {
  /** Outer ring, lng/lat, closed. */
  ring: [number, number][];
  areaKm2: number;
  widthKm: number;
  level: HexLevel;
  /** The point it was found by, lng/lat. */
  point: readonly [lng: number, lat: number];
}

/** How well recorded a cell's surroundings are. */
export interface Recording {
  hex: RatedHex;
  /** All life, or the one group asked for. */
  overall: GroupRating;
  /** The main groups with species found there, most species first; none when one group was asked for. */
  groups: GroupRating[];
}

/** A hexagon as the maps file it. */
interface HexPlace {
  level: HexLevel;
  tile: number;
  /** Its place within the tile. */
  place: number;
}

/** The hexagon to rate a cell by: the smallest at least as large as the cell, or undefined for a cell too large for any. */
function hexSizeFor(cellAreaKm2: number) {
  const largest = HEX_SIZES.at(-1)!;
  const fits = HEX_SIZES.find(({ areaKm2 }) => areaKm2 >= cellAreaKm2);
  return fits ?? (cellAreaKm2 <= largest.areaKm2 * MOST_CELL_SHARE ? largest : undefined);
}

async function fetchFile(path: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`Richness data: ${path} answered ${response.status}`);
  return response.arrayBuffer();
}

/** One group's rating in a hexagon, from a file that may hold it. */
async function rate(file: ArrayBuffer, group: number, title: string, place: number): Promise<GroupRating> {
  const hexes = await readHexes(file, group);
  const row = hexes?.places.indexOf(place) ?? -1;
  if (!hexes || row < 0) return { group, title, found: 0, records: 0, step: RECORDING_STEPS.unknown };
  const found = hexes.found[row]!;
  const step = recordingStep(found, hexes.richness[row]!, hexes.firmness[row]!);
  return { group, title, found, records: Math.round(hexes.records[row]!), step };
}

/** The names of the groups around one in the table, all life left out. */
function groupsAround({ names, parents }: GroupTable, group: number): string[] {
  const around: string[] = [];
  for (let parent = parents[group]!; parent > 0; parent = parents[parent]!) around.push(names[parent]!);
  return around;
}

/**
 * A taxon's place in the table. The baked places move from month to month and some groups share a name and rank, so it is
 * found by name, rank and the groups around it.
 * @returns Undefined when the maps don't hold it.
 */
export function findGroup(table: GroupTable, usage: NameUsage): number | undefined {
  const rank = table.ranks.indexOf(usage.rank.toLowerCase());
  const lineage = new Set(LINEAGE_RANKS.map((rankName) => usage[rankName]));
  const group = table.names.findIndex(
    (name, index) =>
      name === usage.canonicalName &&
      table.rankOf[index] === rank &&
      groupsAround(table, index).every((around) => lineage.has(around)),
  );
  return group < 0 ? undefined : group;
}

const EMPTY_FILE = new Uint32Array(1).buffer;

/** Rates all life and each main group. */
async function rateMainGroups(index: GroupIndex, { level, tile, place }: HexPlace, signal: AbortSignal) {
  const path = mainFileOf(index, level, tile);
  const file = path ? await fetchFile(path, signal) : EMPTY_FILE;
  const [overall, ...groups] = await Promise.all([
    rate(file, index.main[ALL_LIFE]!, 'All life', place),
    ...Object.entries(MAIN_GROUP_TITLES)
      .filter(([name]) => name in index.main)
      .map(([name, title]) => rate(file, index.main[name]!, title, place)),
  ]);
  const present = groups.filter(({ found }) => found > 0).sort((left, right) => right.found - left.found);
  return { overall, groups: present };
}

/** Rates any one group. */
async function rateGroup(
  index: GroupIndex,
  { level, tile, place }: HexPlace,
  group: number,
  title: string,
  signal: AbortSignal,
): Promise<GroupRating> {
  const path = fileOf(index, level, tile, group);
  return rate(path ? await fetchFile(path, signal) : EMPTY_FILE, group, title, place);
}

/** Rates one taxon's group, or null when the maps don't hold it (a species, or a group with too few of them). */
async function rateTaxon(
  index: GroupIndex,
  hexPlace: HexPlace,
  taxonKey: number,
  signal: AbortSignal,
): Promise<Pick<Recording, 'overall' | 'groups'> | null> {
  const usage = await getSpecies(taxonKey, signal);
  // Species and below have no map, so don't fetch the table to find that out.
  if (!LINEAGE_RANKS.some((rank) => rank === usage.rank.toLowerCase())) return null;
  const { table, names } = await loadCatalogue();
  const group = findGroup(table, usage);
  if (group === undefined) return null;
  const title = MAIN_GROUP_TITLES[table.names[group]!] ?? nameOf(table, names, group).title;
  return { overall: await rateGroup(index, hexPlace, group, title, signal), groups: [] };
}

/** The hexagon at a point, with its longitude on the point's own copy of the world. */
function hexagonAt([lng, lat]: readonly [number, number], level: HexLevel): { hex: RatedHex; hexPlace: HexPlace } {
  const cell = latLngToCell(lat, lng, level);
  const tile = tileOf(getBaseCellNumber(cell), level);
  return {
    hex: {
      ring: ringNear(cell, lng),
      areaKm2: cellArea(cell, UNITS.km2),
      widthKm: HEX_WIDTH_KM[level],
      level,
      point: [lng, lat],
    },
    hexPlace: { level, tile, place: placeOf(cell, level) - tileStart(tile, level) },
  };
}

/**
 * How well recorded the hexagon around a map cell is.
 * @param centre The cell's centre, lng/lat; its longitude may be on another copy of the world.
 * @param cellAreaKm2 The cell's area, which picks the hexagon's size.
 * @param taxonKey One group to rate, or undefined for all life and each main group.
 * @returns Null when there is no rating to give: the cell is too large, or the taxon isn't a mapped group.
 * @throws Error when the maps can't be loaded.
 */
export async function recordingAround(
  [lng, lat]: readonly [number, number],
  cellAreaKm2: number,
  taxonKey: number | undefined,
  signal: AbortSignal,
): Promise<Recording | null> {
  const size = hexSizeFor(cellAreaKm2);
  if (!size) return null;
  const { hex, hexPlace } = hexagonAt([lng, lat], size.level);
  const index = await loadIndex();
  signal.throwIfAborted();
  const ratings =
    taxonKey === undefined
      ? await rateMainGroups(index, hexPlace, signal)
      : await rateTaxon(index, hexPlace, taxonKey, signal);
  return ratings && { hex, ...ratings };
}

/**
 * How well recorded one of the maps' own hexagons is, for a group and for the main ones beside it.
 * @param point Anywhere in the hexagon, lng/lat.
 * @param group The group's place in the table.
 * @param title What to call it.
 * @throws Error when the maps can't be loaded.
 */
export async function recordingIn(
  point: readonly [number, number],
  level: HexLevel,
  { group, title }: Pick<GroupRating, 'group' | 'title'>,
  signal: AbortSignal,
): Promise<Recording> {
  const { hex, hexPlace } = hexagonAt(point, level);
  const index = await loadIndex();
  signal.throwIfAborted();
  const main = await rateMainGroups(index, hexPlace, signal);
  const ratings = [main.overall, ...main.groups];
  const overall =
    ratings.find((rating) => rating.group === group) ?? (await rateGroup(index, hexPlace, group, title, signal));
  return { hex, overall, groups: ratings.filter((rating) => rating.group !== group && rating.found > 0) };
}
