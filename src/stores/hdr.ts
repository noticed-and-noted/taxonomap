/** The HDR trial: the busiest dots glow brighter than white (`?hdr=1`, with the dots on), on a screen that can show it. */
import { atom } from 'nanostores';
import { codecs, urlAtom } from './url-sync';

/** Whether the viewer has asked for the glow. */
export const $hdr = urlAtom(codecs.bool('hdr', { scope: 'map' }));

/** Whether the browser can draw the glow and the window is on a screen with room above white for it. */
export const $canShowHdr = atom(false);

const HDR_QUERY = '(dynamic-range: high)';

/**
 * Keeps `$canShowHdr` as the window moves between screens, until stopped.
 * @returns Stops it.
 */
export function followHdrScreen(): () => void {
  const query = window.matchMedia(HDR_QUERY);
  const sync = () => $canShowHdr.set('gpu' in navigator && query.matches);
  sync();
  query.addEventListener('change', sync);
  return () => query.removeEventListener('change', sync);
}
