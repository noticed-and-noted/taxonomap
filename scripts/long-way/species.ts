/** Bakes one journey's species: where each was recorded, in which months, and a photo of it. */
import { cellAt } from '~/lib/long-way/grid';
import { toVector } from '~/lib/long-way/vectors';
import { PHYLUM_OF, type CastEntry, type JourneyBake } from './cast';
import { cached, INAT_BASE, mercatorDown, monthlyPlaces, recordedPlaces, type TileMark, type TileRef } from './tiles';

/** GBIF gathers a month's records into boxes this many degrees across on tiles at this zoom. */
const BOX_DEGREES = 1.40625;
const MONTH_ZOOM = 2;
const TILES_ACROSS = 2 ** MONTH_ZOOM;

export interface BakedSpecies {
  key: number;
  scientific: string;
  english: string;
  role: string;
  value: number;
  ease?: number;
  photo?: { url: string; credit: string; licence: string };
  /** Pairs of cell number (as the step from the last) and a bit per month, January lowest, in base 36. */
  cells: string;
}

const boxOf = ({ lng, lat }: TileMark) => `${Math.floor(lng / BOX_DEGREES)},${Math.floor(lat / BOX_DEGREES)}`;

const wrapLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

/** Whether a place is in the part of the world a journey plays in. */
function isInside({ lng, lat }: TileMark, [west, south, east, north]: JourneyBake['bounds']): boolean {
  if (lat < south || lat > north) return false;
  return [lng, lng - 360].some((turned) => turned >= west && turned <= east);
}

/** The tiles that hold any of these places. */
function tilesHolding(places: readonly TileMark[]): TileRef[] {
  const names = new Set(
    places.map(({ lng, lat }) => {
      const column = Math.min(TILES_ACROSS - 1, Math.floor(((wrapLng(lng) + 180) / 360) * TILES_ACROSS));
      const row = Math.min(TILES_ACROSS - 1, Math.max(0, Math.floor(mercatorDown(lat) * TILES_ACROSS)));
      return `${column}/${row}`;
    }),
  );
  return [...names].map((name) => {
    const [column, row] = name.split('/').map(Number) as [number, number];
    return { zoom: MONTH_ZOOM, column, row };
  });
}

/** The cells a taxon was recorded in, each with a bit for every month it was recorded there. */
export async function cellMonths(taxonKey: number, journey: JourneyBake): Promise<Map<number, number>> {
  const places = (await recordedPlaces(taxonKey)).filter((place) => isInside(place, journey.bounds));
  const tiles = tilesHolding(places);
  const monthsOfBox = new Map<string, number>();
  await Promise.all(
    journey.months.flatMap((month) =>
      tiles.map(async (tile) => {
        for (const mark of await monthlyPlaces(taxonKey, month, tile)) {
          monthsOfBox.set(boxOf(mark), (monthsOfBox.get(boxOf(mark)) ?? 0) | (1 << (month - 1)));
        }
      }),
    ),
  );
  const found = new Map<number, number>();
  for (const place of places) {
    const cell = cellAt(toVector(place.lng, place.lat)).index;
    found.set(cell, (found.get(cell) ?? 0) | (monthsOfBox.get(boxOf(place)) ?? 0));
  }
  return found;
}

/** Cells and months as a short string. */
export function packCells(cells: ReadonlyMap<number, number>): string {
  let last = 0;
  return [...cells]
    .toSorted(([left], [right]) => left - right)
    .map(([cell, months]) => {
      const step = cell - last;
      last = cell;
      return `${step.toString(36)}.${months.toString(36)}`;
    })
    .join(' ');
}

interface TaxonMatch {
  usageKey?: number;
  acceptedUsageKey?: number;
  canonicalName?: string;
  rank?: string;
  matchType?: string;
}

/** GBIF's key for a scientific name. */
export async function taxonKeyOf(scientific: string): Promise<number> {
  const phylum = PHYLUM_OF[scientific];
  const query = new URLSearchParams({ name: scientific, ...(phylum && { phylum, rank: 'GENUS' }) });
  const body = await cached(`https://api.gbif.org/v1/species/match?${query}`);
  const match = JSON.parse(body.toString()) as TaxonMatch;
  const key = match.acceptedUsageKey ?? match.usageKey;
  if (!key || match.matchType !== 'EXACT' || match.canonicalName !== scientific)
    throw new Error(`GBIF doesn't know ${scientific}`);
  return key;
}

interface InatPhoto {
  medium_url: string | null;
  attribution_name?: string | null;
  attribution: string;
  license_code: string | null;
}

interface InatTaxon {
  id: number;
  name: string;
  default_photo: InatPhoto | null;
  taxon_photos?: { photo: InatPhoto }[];
}

async function inatTaxa(path: string): Promise<InatTaxon[]> {
  const body = await cached(`${INAT_BASE}v1/${path}`);
  return body.length ? (JSON.parse(body.toString()) as { results: InatTaxon[] }).results : [];
}

const isOpen = (photo: InatPhoto | null): photo is InatPhoto => Boolean(photo?.license_code && photo.medium_url);

/** iNaturalist's lead photo of a taxon, or its next one that is openly licensed. */
async function photoOf(scientific: string): Promise<BakedSpecies['photo']> {
  const query = new URLSearchParams({ q: scientific, is_active: 'true', per_page: '10' });
  const taxon = (await inatTaxa(`taxa?${query}`)).find((found) => found.name === scientific);
  if (!taxon) return undefined;
  const others = async () => (await inatTaxa(`taxa/${taxon.id}`))[0]?.taxon_photos?.map(({ photo }) => photo) ?? [];
  const photo = isOpen(taxon.default_photo) ? taxon.default_photo : (await others()).find(isOpen);
  if (!photo) return undefined;
  const credit = photo.attribution_name ?? photo.attribution.replace(/^\(c\)\s*/, '').split(',')[0]!;
  return { url: photo.medium_url!, credit, licence: photo.license_code! };
}

/** Everything the game needs to know about one cast member. */
export async function bakeSpecies(entry: CastEntry, journey: JourneyBake): Promise<BakedSpecies> {
  const key = await taxonKeyOf(entry.scientific);
  const cells = await cellMonths(key, journey);
  const photo = await photoOf(entry.scientific);
  return { key, ...entry, ...(photo && { photo }), cells: packCells(cells) };
}
