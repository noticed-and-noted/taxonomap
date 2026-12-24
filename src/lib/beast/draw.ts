/**
 * Draws a player's beast: an animal photographed on their birthday as near their place as any was, with two others
 * from the same search to guess between.
 *   species found → 1 facet request for each area searched, widening until one has an animal
 *   names         → the baked index's, then iNaturalist's and GBIF's, for the first few in the player's order
 *   the beast     → 1 search for its photo, then its record, its species and its months
 */
import {
  findImages,
  getOccurrence,
  type AllowedLicence,
  type GbifImage,
  type Occurrence,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { distanceAndDirection } from '~/lib/map/taxonView';
import { resolveNames } from '~/lib/species/groups';
import { seedOf, shuffledBy } from './ranking';
import { beastFilter, reachesFrom, speciesFound, type BeastPlace, type Birthday, type SearchReach } from './search';
import { beastNames, loadBeastSpecies, type BeastSpecies } from './species';

/** The record behind a beast, as far as its card tells it. */
export interface BeastSighting {
  /** The year it was recorded, when the record gives one. */
  year?: number | undefined;
  /** How far from the player's place, in km. */
  distanceKm: number;
  /** ISO code of the country it was in. */
  countryCode?: string | undefined;
  /** How far the search had to look. */
  reach: SearchReach;
}

export interface Beast extends BeastSpecies {
  photo: GbifImage;
  sighting: BeastSighting;
}

/** One of the names to guess between. */
export type GuessOption = Pick<BeastSpecies, 'key' | 'name' | 'isScientific'>;

export interface Draw {
  beast: Beast;
  /** The beast among the others, shuffled; the beast alone when the search found nothing else. */
  options: GuessOption[];
}

/** How many species in the player's order are named; those with a common name go first. */
const NAMED_COUNT = 8;
const OPTIONS_COUNT = 3;
const PHOTOS_READ = 5;

/** A card crops the photo and draws words round it, which ShareAlike and NoDerivatives photos don't freely allow. */
const CARD_LICENCES: readonly AllowedLicence[] = ['CC0', 'CC-BY', 'CC-BY-NC'];

interface Contender {
  key: number;
  commonName: string | null;
}

/** The first few species in the player's order, those with a common name first. */
async function contendersFrom(keys: readonly number[], seed: string, signal: AbortSignal): Promise<Contender[]> {
  const first = shuffledBy(keys, seed, (key) => key).slice(0, NAMED_COUNT);
  const names = await beastNames(first, signal);
  const contenders = first.map((key) => ({ key, commonName: names.get(key) ?? null }));
  return [
    ...contenders.filter((contender) => contender.commonName),
    ...contenders.filter((contender) => !contender.commonName),
  ];
}

/** The first contender with a photo a card may use, and that photo; null when none has one. */
async function firstPictured(contenders: readonly Contender[], filter: OccurrenceFilter, signal: AbortSignal) {
  for (const contender of contenders) {
    const { images } = await findImages({ ...filter, taxonKey: contender.key }, { limit: PHOTOS_READ, signal });
    const photo = images.find((image) => CARD_LICENCES.includes(image.licence));
    if (photo) return { ...contender, photo };
  }
  return null;
}

/** What the card tells of the record. */
function sightingOf(record: Occurrence, place: BeastPlace, reach: SearchReach): BeastSighting {
  const { distanceKm } = distanceAndDirection(
    [place.lng, place.lat],
    // The search asks only for records with coordinates.
    [record.decimalLongitude!, record.decimalLatitude!],
  );
  return { year: record.year, distanceKm, countryCode: record.countryCode, reach };
}

/** The beast and the first contenders beside it, shuffled so that its place gives nothing away. */
async function optionsBeside(beast: Beast, contenders: readonly Contender[], seed: string, signal: AbortSignal) {
  const others = contenders.filter(({ key }) => key !== beast.key).slice(0, OPTIONS_COUNT - 1);
  const scientificNames = await resolveNames(
    others.filter(({ commonName }) => !commonName).map(({ key }) => key),
    signal,
  );
  const decoys = others.flatMap(({ key, commonName }): GuessOption[] => {
    const name = commonName ?? scientificNames.get(key);
    return name ? [{ key, name, isScientific: !commonName }] : [];
  });
  const options = [{ key: beast.key, name: beast.name, isScientific: beast.isScientific }, ...decoys];
  return shuffledBy(options, `${seed}?`, ({ key }) => key);
}

/** The draw from one search, or null when it finds no animal with a photo to use. */
async function drawWithin(
  birthday: Birthday,
  place: BeastPlace,
  reach: SearchReach,
  signal: AbortSignal,
): Promise<Draw | null> {
  const filter = beastFilter(birthday, place, reach);
  const keys = await speciesFound(filter, signal);
  if (!keys.length) return null;

  const seed = seedOf(birthday, place);
  const contenders = await contendersFrom(keys, seed, signal);
  const pictured = await firstPictured(contenders, filter, signal);
  if (!pictured) return null;

  const [species, record] = await Promise.all([
    loadBeastSpecies(pictured.key, signal, pictured.commonName),
    getOccurrence(pictured.photo.occurrenceKey),
  ]);
  const beast = { ...species, photo: pictured.photo, sighting: sightingOf(record, place, reach) };
  return { beast, options: await optionsBeside(beast, contenders, seed, signal) };
}

/**
 * The player's beast, from the closest search that has one.
 * @returns The draw, or null when not even the whole world has an animal for the day.
 * @throws When GBIF can't be reached, or the draw is aborted.
 */
export async function drawBeast(birthday: Birthday, place: BeastPlace, signal: AbortSignal): Promise<Draw | null> {
  for (const reach of reachesFrom(place)) {
    const draw = await drawWithin(birthday, place, reach, signal);
    signal.throwIfAborted();
    if (draw) return draw;
  }
  return null;
}
