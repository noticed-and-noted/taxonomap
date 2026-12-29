/** How much of each hexagon is land, so that open sea is never listed as a gap. `scripts/gis-land.ts` writes the files. */
import land2 from '~/data/gis/land-2.bin?url';
import land3 from '~/data/gis/land-3.bin?url';
import land4 from '~/data/gis/land-4.bin?url';
import land5 from '~/data/gis/land-5.bin?url';
import land6 from '~/data/gis/land-6.bin?url';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { loadPacked } from './packed';

const FILES: Readonly<Record<HexLevel, string>> = { 2: land2, 3: land3, 4: land4, 5: land5, 6: land6 };

/** A level's land: the percent of each hexagon, by its place in the grid (hexGrid.ts). */
export type LandShares = Uint8Array;

const loading = new Map<HexLevel, Promise<LandShares>>();

/**
 * Loads a level's land, or gives what is already loaded.
 * @throws Error when it can't be loaded; the next call tries again.
 */
export function loadLand(level: HexLevel): Promise<LandShares> {
  const pending =
    loading.get(level) ??
    loadPacked(FILES[level]).catch((failure: unknown) => {
      loading.delete(level);
      throw failure;
    });
  loading.set(level, pending);
  return pending;
}
