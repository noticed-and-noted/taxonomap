/** What the screen can show of the dots' light, and whether it is being drawn. */
import { atom, computed } from 'nanostores';

/** Whether the window is on a screen with room above white. */
const $isHdrScreen = atom(false);

/** Whether the browser's canvas can go past white: known once the glow opens one, and taken as so until then. */
export const $isHdrCanvas = atom(true);

/** Whether dots can shine brighter than white here. */
export const $canShowHdr = computed([$isHdrScreen, $isHdrCanvas], (isScreen, isCanvas) => isScreen && isCanvas);

/** Whether the glow draws the dots now, so the map leaves its own out. */
export const $glowDraws = atom(false);

const HDR_QUERY = '(dynamic-range: high)';

/**
 * Keeps `$canShowHdr` as the window moves between screens, until stopped.
 * @returns Stops it.
 */
export function followHdrScreen(): () => void {
  const query = window.matchMedia(HDR_QUERY);
  const sync = () => $isHdrScreen.set('gpu' in navigator && query.matches);
  sync();
  query.addEventListener('change', sync);
  return () => query.removeEventListener('change', sync);
}
