/** Where an animal is recorded, for scoring a pin and showing the answer on the globe. */
import { countRequest, isEmptyTile, worldTileUrl } from '~/lib/gbif';
import { decodeOffThread } from '~/lib/map/hexDecoder';
import type { Hex, LngLat } from '~/lib/map/occGrid';
import { nearestHex } from '~/lib/map/taxonView';

/** Cells across the world: about 160 km wide at the equator. */
const WORLD_HEX_PER_TILE = 256;

/** Cells with fewer records are left out, as one stray record (a vagrant, a typing error) isn't where an animal lives. */
const MIN_RECORDS = 3;

/** Sightings and recordings only: museum drawers and zoos aren't where an animal lives. */
const LIVING_RECORDS = ['HUMAN_OBSERVATION', 'MACHINE_OBSERVATION'] as const;

/**
 * The cells an animal is recorded in, worldwide.
 * @throws Error when GBIF doesn't answer, or has nowhere to show.
 */
export async function loadRange(taxonKey: number, signal?: AbortSignal): Promise<Hex[]> {
  const url = worldTileUrl({ taxonKey, basisOfRecord: LIVING_RECORDS }, WORLD_HEX_PER_TILE);
  const response = await fetch(url, { ...(signal && { signal }) });
  countRequest('tile');
  if (!response.ok || (await isEmptyTile(response))) throw new Error('No range to show');
  // The tile pads itself with copies of its own edge cells: count each cell once.
  const cells = (await decodeOffThread(await response.arrayBuffer(), { x: 0, y: 0 }, 0)).filter(
    (hex) => hex.properties.home && hex.properties.total > 0,
  );
  const wellRecorded = cells.filter((hex) => hex.properties.total >= MIN_RECORDS);
  const range = wellRecorded.length ? wellRecorded : cells;
  if (!range.length) throw new Error('No range to show');
  return range;
}

/** Where a pin landed against a range. */
export interface Landing {
  distanceKm: number;
  /** The middle of the nearest cell, to turn the globe to. */
  nearest: LngLat;
}

/** How far a pin is from the nearest cell of a range (which is never empty: see loadRange). */
export function landingOf(pin: LngLat, range: readonly Hex[]): Landing {
  const { distanceKm, extent } = nearestHex(range, pin)!;
  const [west, south, east, north] = extent;
  return { distanceKm, nearest: [(west + east) / 2, (south + north) / 2] };
}
