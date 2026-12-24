/** Opening a species or group from the header search in one of the map's modes. */
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';
import type { MapDestinationId } from '~/lib/destinations';
import type { NameHit } from '~/lib/gbif';
import { $openAboutKey } from './about';
import { $analyseView, analyseSpecies } from './analyse';
import { showMapDestination } from './destination';
import { $panel } from './explorer';
import { $occurrenceFilter } from './filters';
import { flyToRecords, shouldFitTaxa } from './fly-to-taxa';
import { $analyseCellPinned, $analysePanelOpen } from './mode';
import { pickRichnessGroup } from './richness';
import { replaceTaxa, taxonFromHit } from './taxon';

/** Filters Explore by a taxon. An open About gives way to the results, or on phones to the map. */
function exploreTaxon(hit: NameHit, isOnMap: boolean): void {
  if ($openAboutKey.get() !== null) $panel.set(window.matchMedia(SIDE_PANEL_QUERY).matches ? 'results' : 'none');
  replaceTaxa(taxonFromHit(hit));
  // From another page, the map goes to its link's taxa as it opens. Just this taxon's records, under the other filters.
  if (isOnMap && shouldFitTaxa()) void flyToRecords({ ...$occurrenceFilter.get(), taxonKeys: [hit.key] });
}

/** Where a taxon opens on the map. */
export interface MapOpening {
  destination: MapDestinationId;
  /** Its group on Richness's maps, as `groupRef` names it; only Richness needs it. */
  richnessGroup?: string | null;
  /** False from another page, whose way to the map is a link. */
  isOnMap: boolean;
}

/** Opens a taxon in a mode of the map, in one history step: as its filter, or as what Analyse shows. */
export function showTaxonOnMap(hit: NameHit, { destination, richnessGroup = null, isOnMap }: MapOpening): void {
  showMapDestination(destination);
  if (destination === 'explore') {
    exploreTaxon(hit, isOnMap);
  } else if (destination === 'richness') {
    pickRichnessGroup(richnessGroup);
    $analysePanelOpen.set(true);
  } else if (destination === 'series') {
    // A pinned cell belongs to the species before.
    $analyseCellPinned.set(false);
    analyseSpecies(hit.key, $analyseView.get());
    $analysePanelOpen.set(true);
  } else {
    // Near me and Areas keep the map on their place, and count only this taxon there.
    replaceTaxa(taxonFromHit(hit));
  }
}
