/**
 * Works out Mystery Hex's candidates: for each place, the hexagon of Explore's grid it falls in and the animals recorded
 * there, with the share of each one's records worldwide that the hexagon holds. `pnpm tsx scripts/mystery-hex.ts <file>`.
 */
import { writeFile } from 'node:fs/promises';
import { getVernacularNames, occurrenceFacets, type OccurrenceFilter } from '~/lib/gbif/server';
import { hexTileUrl } from '~/lib/gbif/maps';
import { decodeHexes, HEX_PER_TILE, ringCentre, tileAt, type Hex, type LngLat } from '~/lib/map/occGrid';
import { geometryOf } from '~/lib/map/style';
import type { NamesSnapshot } from '~/lib/data/types';
import { englishName } from '~/lib/species/names';
import { PUZZLE_PLACES, type PuzzlePlace } from './mystery-hex-places';

/** Explore's grid level whose hexagons are about 90 km across. */
const GRID_LEVEL = 4;
const FIRST_YEAR = 1990;
/** Fewer records than this could be one visitor's day out. */
const MIN_RECORDS = 25;
const PLACES_AT_ONCE = 4;
/** GBIF's searches fail on much longer addresses. */
const KEYS_PER_SEARCH = 100;
const TELLING_PER_GROUP = 12;
const COMMON_PER_GROUP = 5;

/** The live app's name index, whose names are the ones its species pages use. */
const NAMES_URL = 'https://app.taxonomap.com/data/names.json';

/** The animals people know by sight, by GBIF key. */
const GROUPS: Readonly<Record<string, readonly number[]>> = {
  bird: [212],
  mammal: [359],
  reptile: [11592253, 11418114, 11493978],
  amphibian: [131],
  butterfly: [797],
};

interface Candidate {
  key: number;
  name: string;
  group: string;
  records: number;
  share: number;
}

const RECORDS: OccurrenceFilter = {
  year: [FIRST_YEAR, new Date().getFullYear()],
  basisOfRecord: ['HUMAN_OBSERVATION', 'MACHINE_OBSERVATION', 'OBSERVATION', 'PRESERVED_SPECIMEN'],
  georeferenced: true,
};

function contains(ring: readonly GeoJSON.Position[], [lng, lat]: LngLat): boolean {
  let isInside = false;
  ring.forEach((corner, index) => {
    const previous = ring[(index + ring.length - 1) % ring.length]!;
    const crosses = corner[1]! > lat !== previous[1]! > lat;
    if (!crosses) return;
    const edgeLng = ((previous[0]! - corner[0]!) * (lat - corner[1]!)) / (previous[1]! - corner[1]!) + corner[0]!;
    if (lng < edgeLng) isInside = !isInside;
  });
  return isInside;
}

async function hexAt(place: PuzzlePlace): Promise<Hex> {
  const point: LngLat = [place.lng, place.lat];
  const tile = tileAt(point, GRID_LEVEL);
  const response = await fetch(hexTileUrl({}, HEX_PER_TILE, GRID_LEVEL, tile));
  const hexes = await decodeHexes(await response.arrayBuffer(), tile, GRID_LEVEL);
  const hex = hexes.find((candidate) => contains(candidate.geometry.coordinates[0]!, point));
  if (!hex) throw new Error(`No hexagon at ${place.name}`);
  return hex;
}

/** Records of each species a filter matches, most-recorded first. */
async function speciesCounts(filter: OccurrenceFilter, facetLimit: number): Promise<Map<number, number>> {
  const { facets } = await occurrenceFacets({ ...RECORDS, ...filter }, ['speciesKey'], { facetLimit });
  return new Map((facets['speciesKey'] ?? []).map(({ name, count }) => [Number(name), count]));
}

async function worldCounts(keys: readonly number[]): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  for (let start = 0; start < keys.length; start += KEYS_PER_SEARCH) {
    const speciesKeys = keys.slice(start, start + KEYS_PER_SEARCH);
    for (const [key, count] of await speciesCounts({ speciesKeys }, KEYS_PER_SEARCH)) counts.set(key, count);
  }
  return counts;
}

/** One group's most telling species in a hexagon, and its commonest. */
async function groupCandidates(group: string, taxonKeys: readonly number[], geometry: string) {
  const here = [...(await speciesCounts({ taxonKeys, geometry }, 300))].filter(([, records]) => records >= MIN_RECORDS);
  const world = await worldCounts(here.map(([key]) => key));
  const rated = here.map(([key, records]) => ({
    key,
    name: '',
    group,
    records,
    share: records / Math.max(world.get(key) ?? 0, records),
  }));
  const telling = [...rated].sort((left, right) => right.share - left.share).slice(0, TELLING_PER_GROUP);
  return [...new Set([...telling, ...rated.slice(0, COMMON_PER_GROUP)])];
}

const indexedNames = fetch(NAMES_URL)
  .then((response) => response.json() as Promise<NamesSnapshot>)
  .then(({ names }) => new Map(names.map(([key, , , commonName]) => [key, commonName])));

/** A species' English name as the app shows it, else GBIF's. */
async function nameOf(key: number): Promise<string | null> {
  const indexed = (await indexedNames).get(key);
  return indexed ?? englishName((await getVernacularNames(key)).results, key) ?? null;
}

async function placeCandidates(place: PuzzlePlace) {
  const hex = await hexAt(place);
  const { ring, wkt } = geometryOf(hex)!;
  const candidates: Candidate[] = [];
  for (const [group, taxonKeys] of Object.entries(GROUPS))
    candidates.push(...(await groupCandidates(group, taxonKeys, wkt)));
  const names = await Promise.all(candidates.map(({ key }) => nameOf(key)));
  const named = candidates.flatMap((candidate, index) => {
    const name = names[index];
    return name ? [{ ...candidate, name }] : [];
  });
  console.log(place.name, named.length);
  return { ...place, centre: ringCentre(ring), ring, records: hex.properties.total, candidates: named };
}

const output = process.argv[2];
if (!output) throw new Error('Say which file to write');
const waiting = PUZZLE_PLACES.slice(...process.argv.slice(3).map(Number));
const done: Awaited<ReturnType<typeof placeCandidates>>[] = [];
async function work() {
  for (let place = waiting.shift(); place; place = waiting.shift()) {
    try {
      done.push(await placeCandidates(place));
      await writeFile(output!, JSON.stringify(done));
    } catch (error) {
      console.warn(place.name, String(error));
    }
  }
}
await Promise.all(Array.from({ length: PLACES_AT_ONCE }, work));
await writeFile(output, JSON.stringify(done));
