/** Ways from Dots into Explore, which has the filters and lists that dots can't: a dot's records, or every record of a group. */
import { MAX_LEVEL } from '~/lib/map/occGrid';
import { $panel, $selectedHex, $taxonKeys } from './explorer';
import { clearFilters } from './filters';
import { $hexGeometry } from './map-messages';
import { setMapMode } from './mode';

/** How many levels finer than a dot's tile the hexagons nearest its square in size are. */
const HEX_LEVELS_FINER = 3;

/** Opens Explore on the picked dot's records, keeping the group and leaving the filters set there before. */
export function exploreDot(): void {
  // Read before switching: leaving Dots drops the dot.
  const [geometry, picked, taxonKeys] = [$hexGeometry.get(), $selectedHex.get(), $taxonKeys.get()];
  if (!geometry || !picked) return;
  setMapMode('explore');
  clearFilters();
  $taxonKeys.set(taxonKeys);
  const [lng, lat, tileZoom = 0] = picked;
  // Geometry first, so the map doesn't look for a hexagon at the point.
  $hexGeometry.set(geometry);
  $selectedHex.set([lng, lat, Math.min(MAX_LEVEL, tileZoom + HEX_LEVELS_FINER)]);
  $panel.set('hex');
}
