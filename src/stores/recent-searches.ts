/**
 * The last few species, groups and places picked in the header search, newest first. They stay in this browser
 * (`localStorage`) and are read when the search opens, so picks made in another tab show too.
 */
import { atom, type ReadableAtom } from 'nanostores';
import { RANK_LABELS } from '~/lib/format';
import type { NameHit } from '~/lib/gbif';
import type { Place } from '~/lib/geocode';

/** A taxon as a recent search keeps it: enough to name it and pick it again. */
export type RecentTaxon = Pick<NameHit, 'key' | 'scientificName' | 'commonName' | 'rank'>;

export type RecentSearch = { kind: 'taxon'; taxon: RecentTaxon } | { kind: 'place'; place: Place };

const STORAGE_KEY = 'recent-searches';

/** Searches kept. */
export const MAX_RECENT_SEARCHES = 3;

/** Sides in a place's bounding box. */
const BBOX_LENGTH = 4;

const $recent = atom<readonly RecentSearch[]>([]);

/** The searches kept, newest first; empty until `loadRecentSearches` has read them. */
export const $recentSearches: ReadableAtom<readonly RecentSearch[]> = $recent;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isOptionalText = (value: unknown) => value === undefined || typeof value === 'string';

function isTaxon(value: unknown): value is RecentTaxon {
  if (!isObject(value)) return false;
  const { key, scientificName, commonName, rank } = value;
  const isNamed = typeof scientificName === 'string' && isOptionalText(commonName);
  return Number.isInteger(key) && isNamed && typeof rank === 'string' && Object.hasOwn(RANK_LABELS, rank);
}

const isBbox = (value: unknown) =>
  value === undefined || (Array.isArray(value) && value.length === BBOX_LENGTH && value.every(Number.isFinite));

function isPlace(value: unknown): value is Place {
  if (!isObject(value)) return false;
  const { name, detail, lng, lat, bbox } = value;
  const isNamed = typeof name === 'string' && isOptionalText(detail);
  return isNamed && Number.isFinite(lng) && Number.isFinite(lat) && isBbox(bbox);
}

/** Whether a stored entry still has the shape this version writes. */
function isRecentSearch(value: unknown): value is RecentSearch {
  if (!isObject(value)) return false;
  return value['kind'] === 'taxon' ? isTaxon(value['taxon']) : value['kind'] === 'place' && isPlace(value['place']);
}

/** Reads the searches kept in this browser, leaving out any it can't use. */
export function loadRecentSearches(): void {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (Array.isArray(stored)) $recent.set(stored.filter(isRecentSearch).slice(0, MAX_RECENT_SEARCHES));
  } catch {
    /* Storage unavailable (private mode, blocked) or unreadable: keep this page's own picks. */
  }
}

/** What makes two searches the same pick. */
const identityOf = (search: RecentSearch) =>
  search.kind === 'taxon' ? `taxon-${search.taxon.key}` : `place-${search.place.lng},${search.place.lat}`;

/** Puts a pick first, dropping its earlier entry and the oldest past the limit. */
function remember(search: RecentSearch): void {
  loadRecentSearches();
  const others = $recent.get().filter((earlier) => identityOf(earlier) !== identityOf(search));
  const kept = [search, ...others].slice(0, MAX_RECENT_SEARCHES);
  $recent.set(kept);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    /* Storage unavailable: the picks last for this page. */
  }
}

/** Remembers a picked species or group. A name still being looked up is left out, as it may yet change. */
export function rememberTaxon({ key, scientificName, commonName, rank, isNamePending }: NameHit): void {
  const taxon: RecentTaxon = { key, scientificName, rank };
  if (commonName && !isNamePending) taxon.commonName = commonName;
  remember({ kind: 'taxon', taxon });
}

/** Remembers a picked place. */
export function rememberPlace(place: Place): void {
  remember({ kind: 'place', place });
}
