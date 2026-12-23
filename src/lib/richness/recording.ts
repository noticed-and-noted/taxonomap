/**
 * How well recorded a place is, from the baked richness maps: the species found in the hexagon around it as a share of
 * the species likely to live there. The app shows the step a hexagon falls on and the species found, and never the
 * estimate itself, which would claim more than it knows.
 */
import { cellArea, cellToBoundary, getBaseCellNumber, latLngToCell, UNITS } from 'h3-js';
import { getSpecies, type NameUsage } from '~/lib/gbif';
import {
  fileOf,
  FIRMNESS,
  loadIndex,
  loadTable,
  mainFileOf,
  readHexes,
  tileOf,
  tileStart,
  type GroupIndex,
  type GroupTable,
  type HexLevel,
} from './groupMaps';
import { placeOf } from './hexPlaces';

/** The steps from "not well recorded" to "well recorded"; `unknown` has too few records to tell. */
export const RECORDING_STEPS = { unknown: 0, notWell: 1, patchily: 2, fairly: 3, well: 4 } as const;
export type RecordingStep = (typeof RECORDING_STEPS)[keyof typeof RECORDING_STEPS];

/** The least share of the likely species found for each step, best first. */
const STEP_SHARES: readonly [RecordingStep, number][] = [
  [RECORDING_STEPS.well, 0.8],
  [RECORDING_STEPS.fairly, 0.6],
  [RECORDING_STEPS.patchily, 0.4],
];
/** An estimate from few records reads low, which would flatter the place, so it can't reach the steps above these. */
const HIGHEST_STEP: Record<number, RecordingStep> = {
  [FIRMNESS.none]: RECORDING_STEPS.unknown,
  [FIRMNESS.thin]: RECORDING_STEPS.patchily,
  [FIRMNESS.low]: RECORDING_STEPS.fairly,
  [FIRMNESS.firm]: RECORDING_STEPS.well,
};

/** Each hex size's mean area and width, smallest first. */
const HEX_SIZES: readonly { level: HexLevel; areaKm2: number; widthKm: number }[] = [
  { level: 5, areaKm2: 253, widthKm: 17 },
  { level: 4, areaKm2: 1_770, widthKm: 45 },
  { level: 3, areaKm2: 12_393, widthKm: 120 },
  { level: 2, areaKm2: 86_801, widthKm: 317 },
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
const FULL_TURN = 360;

/** What has been found of a group in the rated hexagon, and how well recorded that makes it. */
export interface GroupRating {
  /** The group's English name. */
  title: string;
  /** Species found since 1990. */
  found: number;
  step: RecordingStep;
}

/** The hexagon a rating is for. */
export interface RatedHex {
  /** Outer ring, lng/lat, closed. */
  ring: [number, number][];
  areaKm2: number;
  widthKm: number;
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

/**
 * The step a hexagon falls on.
 * @param richness The species likely to live there; 0 where there is no estimate.
 * @param firmness One of `FIRMNESS`.
 */
export function recordingStep(found: number, richness: number, firmness: number): RecordingStep {
  if (!richness) return RECORDING_STEPS.unknown;
  const share = found / richness;
  const step = STEP_SHARES.find(([, least]) => share >= least)?.[0] ?? RECORDING_STEPS.notWell;
  return Math.min(step, HIGHEST_STEP[firmness]!) as RecordingStep;
}

/** The hexagon to rate a cell by: the smallest at least as large as the cell, or undefined for a cell too large for any. */
function hexSizeFor(cellAreaKm2: number) {
  const largest = HEX_SIZES.at(-1)!;
  const fits = HEX_SIZES.find(({ areaKm2 }) => areaKm2 >= cellAreaKm2);
  return fits ?? (cellAreaKm2 <= largest.areaKm2 * MOST_CELL_SHARE ? largest : undefined);
}

/** A cell's outline on the same side of the antimeridian, and the same copy of the world, as `lng`. */
function ringNear(cell: string, lng: number): [number, number][] {
  return cellToBoundary(cell, true).map(([cornerLng, cornerLat]) => [
    cornerLng! + Math.round((lng - cornerLng!) / FULL_TURN) * FULL_TURN,
    cornerLat!,
  ]);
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
  if (!hexes || row < 0) return { title, found: 0, step: RECORDING_STEPS.unknown };
  const found = hexes.found[row]!;
  return { title, found, step: recordingStep(found, hexes.richness[row]!, hexes.firmness[row]!) };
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

/** Rates one taxon's group, or null when the maps don't hold it (a species, or a group with too few of them). */
async function rateTaxon(
  index: GroupIndex,
  { level, tile, place }: HexPlace,
  taxonKey: number,
  signal: AbortSignal,
): Promise<Pick<Recording, 'overall' | 'groups'> | null> {
  const usage = await getSpecies(taxonKey, signal);
  // Species and below have no map, so don't fetch the table to find that out.
  if (!LINEAGE_RANKS.some((rank) => rank === usage.rank.toLowerCase())) return null;
  const table = await loadTable(index);
  const group = findGroup(table, usage);
  if (group === undefined) return null;
  const path = fileOf(index, level, tile, group);
  const file = path ? await fetchFile(path, signal) : EMPTY_FILE;
  const title = MAIN_GROUP_TITLES[table.names[group]!] ?? table.names[group]!;
  return { overall: await rate(file, group, title, place), groups: [] };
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
  const { level, widthKm } = size;
  const cell = latLngToCell(lat, lng, level);
  const index = await loadIndex();
  signal.throwIfAborted();
  const tile = tileOf(getBaseCellNumber(cell), level);
  const hexPlace = { level, tile, place: placeOf(cell, level) - tileStart(tile, level) };
  const ratings =
    taxonKey === undefined
      ? await rateMainGroups(index, hexPlace, signal)
      : await rateTaxon(index, hexPlace, taxonKey, signal);
  if (!ratings) return null;
  return { hex: { ring: ringNear(cell, lng), areaKm2: cellArea(cell, UNITS.km2), widthKm }, ...ratings };
}
