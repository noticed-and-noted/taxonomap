/** The towns Turf War deals hands to: the one the viewer picks, and the rivals that will always take a fight. */
import { round } from '~/lib/gbif';

export interface Town {
  name: string;
  lat: number;
  lng: number;
}

/** Well-recorded towns around the world, for a practice match or a first go. */
export const RIVAL_TOWNS: readonly Town[] = [
  { name: 'Whitby', lat: 54.486, lng: -0.613 },
  { name: 'Cairns', lat: -16.92, lng: 145.77 },
  { name: 'Reykjavík', lat: 64.147, lng: -21.94 },
  { name: 'Boulder', lat: 40.015, lng: -105.27 },
  { name: 'Knysna', lat: -34.036, lng: 23.047 },
  { name: 'Monteverde', lat: 10.301, lng: -84.81 },
  { name: 'Swindon', lat: 51.558, lng: -1.781 },
];

const STORAGE_KEY = 'turf-war-town';

/** Longest town name kept, so a doctored link can't fill the page. */
export const MAX_TOWN_NAME = 40;

/** Decimal places kept of a town's position: about a kilometre, plenty for a town. */
const TOWN_DECIMALS = 2;

/** A town ready to deal to: its name cut to length, its position rounded so everyone who picks it gets the same hand. */
export function asTown({ name, lat, lng }: Town): Town {
  return { name: name.slice(0, MAX_TOWN_NAME), lat: round(lat, TOWN_DECIMALS), lng: round(lng, TOWN_DECIMALS) };
}

/** Whether a stored value is a town. */
function isTown(value: unknown): value is Town {
  const town = value as Partial<Town> | null;
  return typeof town?.name === 'string' && Number.isFinite(town.lat) && Number.isFinite(town.lng);
}

/** The town picked on the last visit, or null. */
export function rememberedTown(): Town | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return isTown(stored) ? asTown(stored) : null;
  } catch {
    // Storage blocked, or a value we didn't write: start afresh.
    return null;
  }
}

/** Remembers a town for the next visit. */
export function rememberTown(town: Town): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(town));
  } catch {
    /* Storage unavailable (private mode, blocked): the town is asked for again next time. */
  }
}
