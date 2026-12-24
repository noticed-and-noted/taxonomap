/** Birthday Beast's words: the dates, how the beast was found, and what a share says. */
import { countryName, full, MONTH_NAMES } from '~/lib/format';
import type { BeastSighting } from './draw';
import { FIRST_REACH_KM, type BeastPlace, type Birthday, type SearchReach } from './search';
import type { BeastSpecies } from './species';

export const BEAST_PATH = '/beast/';
/** The query key a shared link names the species by. */
const SPECIES_PARAM = 'species';

const LEAP_YEAR = 2024;

/** How many days a month can have; February's 29th is somebody's birthday. */
export const daysInMonth = (month: number): number => new Date(LEAP_YEAR, month, 0).getDate();

/** "14 June" */
export const birthdayText = ({ month, day }: Birthday): string => `${day} ${MONTH_NAMES[month - 1]}`;

const isWidened = (reach: SearchReach) => reach !== FIRST_REACH_KM;

/** "4 km from Cardiff", "less than 1 km from Cardiff" */
function distanceText(distanceKm: number, place: BeastPlace): string {
  const rounded = Math.round(distanceKm);
  return `${rounded ? `about ${full(rounded)} km` : 'less than 1 km'} from ${place.name}`;
}

/** When and where the beast was photographed: "14 June 2021, about 4 km from Cardiff". */
export function sightingText(sighting: BeastSighting, birthday: Birthday, place: BeastPlace): string {
  const date = [birthdayText(birthday), sighting.year].filter(Boolean).join(' ');
  const country = sighting.reach === 'world' && sighting.countryCode ? ` in ${countryName(sighting.countryCode)}` : '';
  return `${date}${country}, ${distanceText(sighting.distanceKm, place)}`;
}

/** What the player is told when the search had to widen; null when it didn't. */
export function widenedText({ reach }: BeastSighting, birthday: Birthday, place: BeastPlace): string | null {
  if (!isWidened(reach)) return null;
  const looked = reach === 'world' ? 'anywhere on Earth' : `up to ${full(reach as number)} km away`;
  return `We found no animal photos to use from ${birthdayText(birthday)} within ${FIRST_REACH_KM} km of ${place.name}, so we looked ${looked}.`;
}

/** What a card may say about its player. */
export interface CardDetails {
  birthday: Birthday;
  place: BeastPlace;
}

/**
 * The two lines on a card saying where its beast comes from.
 * @param details The player's birthday and place, or null to leave them off.
 */
export function cardLines(sighting: BeastSighting, details: CardDetails | null): [string, string] {
  const { reach } = sighting;
  const area = reach === 'world' ? 'the whole world' : `${full(reach)} km`;
  const search = isWidened(reach) ? `Search widened to ${area}` : `Found within ${area}`;
  if (details) return [sightingText(sighting, details.birthday, details.place), search];
  return ['Really recorded on my birthday', isWidened(reach) ? search : `${search} of my place`];
}

/** The link a player shares: it names the species and nothing about the player or the record. */
export function beastLink(origin: string, speciesKey: number): string {
  return `${origin}${BEAST_PATH}?${SPECIES_PARAM}=${speciesKey}`;
}

/** The species a shared link names, or null. */
export function sharedSpeciesKey(search: string): number | null {
  const value = new URLSearchParams(search).get(SPECIES_PARAM) ?? '';
  return /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

const VOWEL_START = /^[aeiou]/i;

/** "a Grey Heron", "an Emperor Moth"; a scientific name takes no article. */
export function withArticle({ name, isScientific }: Pick<BeastSpecies, 'name' | 'isScientific'>): string {
  if (isScientific) return name;
  return `${VOWEL_START.test(name) ? 'an' : 'a'} ${name}`;
}

/** The words that go with a shared card or link. */
export function shareText(species: Pick<BeastSpecies, 'name' | 'isScientific' | 'rarity'>): string {
  return `My birthday beast is ${withArticle(species)} (${species.rarity}). What’s yours?`;
}
