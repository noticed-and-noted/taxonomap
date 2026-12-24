/**
 * The map lent to a game: it starts from the plain map of every record, lights up the species the game asks for, and
 * goes back to the viewer's own filters, mode and view as they leave.
 */
import { $taxonKeys, DEFAULT_VIEW } from './explorer';
import { flyToRecords } from './fly-to-taxa';
import { $flyTo, $mapMode } from './map-messages';
import { borrowMapState } from './url-sync';

/** The basemap is the viewer's choice of look, so a game keeps it. */
const KEPT_PARAMS = ['base'];

/**
 * Takes the map for a game until the viewer leaves the page.
 * @returns Gives it back at once.
 */
export function borrowMap(): () => void {
  const putBack = borrowMapState(KEPT_PARAMS);
  $mapMode.set('look');
  // The default view, but in the part of the map the game's panel leaves clear.
  $flyTo.set({ kind: 'point', ...DEFAULT_VIEW });

  const giveBack = () => {
    document.removeEventListener('astro:before-preparation', giveBack, true);
    if ($mapMode.get() !== 'look') return;
    $mapMode.set('explore');
    putBack();
  };

  // Captured, so the viewer's own params are back before url-sync adds them to the map's address.
  document.addEventListener('astro:before-preparation', giveBack, true);
  return giveBack;
}

/** Shows only these species' records on the map, and goes to them. */
export function lightUp(taxonKeys: readonly number[]): void {
  $taxonKeys.set([...taxonKeys].sort((left, right) => left - right));
  void flyToRecords();
}
