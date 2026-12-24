/** Which of the header search's destinations on the map is open, and opening another. */
import { computed } from 'nanostores';
import type { MapDestinationId } from '~/lib/destinations';
import { $analyseTab, showAnalyseTab } from './analyse';
import { $mode, setMapMode } from './mode';

/** The map's open destination: its mode, or Analyse's open tab. */
export const $mapDestination = computed([$mode, $analyseTab], (mode, tab): MapDestinationId =>
  mode === 'analyse' ? tab : mode,
);

/** Switches the map to a mode, or to Analyse on one of its tabs, in one history step. */
export function showMapDestination(destination: MapDestinationId): void {
  if (destination === 'richness' || destination === 'series') {
    setMapMode('analyse');
    showAnalyseTab(destination);
    return;
  }
  setMapMode(destination);
}
