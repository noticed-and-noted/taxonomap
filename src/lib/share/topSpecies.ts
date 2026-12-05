/**
 * The share image's top species: the most recorded in an area, named as the tables name them, each with its lead photo
 * and the credit its licence asks for.
 *   species → 1 facet request
 *   photos  → the tables' own lead photo lookups (see species/groups.ts)
 */
import {
  canvasPhotoUrl,
  countRequest,
  photoCrossOrigin,
  polygonToWkt,
  thumbnailUrl,
  type OccurrenceFilter,
  type ThumbSize,
  type UsableImage,
} from '~/lib/gbif';
import { capitalise } from '~/lib/format';
import type { Bbox } from '~/lib/map/taxonView';
import { photosForKeys, resolveNames, topSpecies, type SpeciesRow } from '~/lib/species/groups';

/** How many species the image shows. */
export const SHARE_SPECIES = 5;

/** A photo loaded for drawing, with what its credit names. */
export interface SharePhoto {
  element: HTMLImageElement;
  licence: string;
  creator?: string | undefined;
  /** Where its crop sits; centred if left out. */
  focus?: PhotoFocus | undefined;
}

/** Where a cropped photo's crop sits, each way from 0 (its left or top edge) to 1 (its right or bottom). */
export interface PhotoFocus {
  across: number;
  down: number;
}

export const CENTRED_FOCUS: PhotoFocus = { across: 0.5, down: 0.5 };

export interface ShareSpecies {
  name: string;
  /** It has no common name, so `name` is the scientific one. */
  isScientific: boolean;
  records: number;
  photo: SharePhoto | null;
}

/** The flat map the image is framed by, as far as its area goes. */
export interface AreaMap {
  getContainer: () => Pick<HTMLElement, 'clientWidth' | 'clientHeight'>;
  unproject: (point: [number, number]) => { lng: number; lat: number };
}

const FULL_TURN = 360;
const WKT_DECIMALS = 3;

/**
 * The area the image shows, as bounds; east may pass 180° on a map that crosses it.
 * @param shown How much of the map, from its top left, isn't under the species panel.
 * @returns The bounds, or undefined for the whole world.
 */
export function shownBounds(map: AreaMap, shown: { across: number; down: number }): Bbox | undefined {
  const { clientWidth, clientHeight } = map.getContainer();
  const { lng: west, lat: north } = map.unproject([0, 0]);
  const { lng: east, lat: south } = map.unproject([clientWidth * shown.across, clientHeight * shown.down]);
  return east - west >= FULL_TURN ? undefined : [west, south, east, north];
}

/** Bounds as WKT for GBIF, split in two where they cross 180°. */
export function boundsWkt([west, south, east, north]: Bbox): string {
  // GBIF takes an edge wider than 180° the short way round the globe, so the long edges get a point halfway.
  const middle = (west + east) / 2;
  const ring: [number, number][] = [
    [west, south],
    [middle, south],
    [east, south],
    [east, north],
    [middle, north],
    [west, north],
  ];
  return polygonToWkt(ring, WKT_DECIMALS);
}

/**
 * The area the image shows, as WKT.
 * @param shown How much of the map, from its top left, isn't under the species panel.
 * @returns The WKT, or undefined for the whole world.
 */
export function shownArea(map: AreaMap, shown: { across: number; down: number }): string | undefined {
  const bounds = shownBounds(map, shown);
  return bounds && boundsWkt(bounds);
}

/** The photo as an image a canvas can draw and still save; null when its host doesn't allow that, or it won't load. */
export async function loadPhoto(image: UsableImage | undefined, size: ThumbSize): Promise<SharePhoto | null> {
  if (!image) return null;
  const url = canvasPhotoUrl(thumbnailUrl(image, size));
  const isSameOrigin = url.startsWith('/');
  const crossOrigin = photoCrossOrigin(url);
  // A photo read without CORS taints the canvas, and the browser then refuses to save the image.
  if (!isSameOrigin && !crossOrigin) return null;
  const element = new Image();
  if (crossOrigin) element.crossOrigin = crossOrigin;
  element.src = url;
  countRequest('image');
  try {
    await element.decode();
  } catch {
    // Missing or unreadable: the species shows its initials.
    return null;
  }
  return { element, licence: image.licence, creator: image.creator ?? image.rightsHolder };
}

/** The photos and names the species' rows still need; the rows do without any that can't be looked up. */
async function lookUp(rows: readonly SpeciesRow[], signal: AbortSignal) {
  const unnamed = rows.filter((row) => row.unnamed).map((row) => row.key);
  const [names, photos] = await Promise.all([
    resolveNames(unnamed, signal),
    photosForKeys(
      rows.map((row) => row.key),
      signal,
    ).catch(() => null),
  ]);
  signal.throwIfAborted();
  return { names, photos };
}

/**
 * The most recorded species a filter matches, with their photos loaded.
 * @throws When GBIF can't be reached, or the load is aborted.
 */
export async function loadTopSpecies(filter: OccurrenceFilter, signal: AbortSignal): Promise<ShareSpecies[]> {
  const rows = await topSpecies(filter, { limit: SHARE_SPECIES, signal });
  const { names, photos } = await lookUp(rows, signal);
  return Promise.all(
    rows.slice(0, SHARE_SPECIES).map(async (row, index): Promise<ShareSpecies> => {
      const commonName = row.commonName ?? photos?.commonNames.get(row.key);
      const scientificName = names.get(row.key) ?? photos?.names.get(row.key) ?? row.scientificName;
      return {
        name: commonName ? capitalise(commonName) : scientificName,
        isScientific: !commonName,
        records: row.records,
        // Only the first is drawn large.
        photo: await loadPhoto(photos?.images.get(row.key), index === 0 ? '800x' : '200x'),
      };
    }),
  );
}
