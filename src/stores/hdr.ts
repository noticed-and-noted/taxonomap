/** The HDR mode of the dots (`?hdr=1`, with the dots on): light brighter than white, on a screen that can show it. */
import { atom, computed } from 'nanostores';
import { $hdrLook } from './hdr-look';
import { codecs, urlAtom } from './url-sync';

/** Whether the viewer has asked for it. */
export const $hdr = urlAtom(codecs.bool('hdr', { scope: 'map' }));

/** Whether the browser can draw it and the window is on a screen with room above white for it. */
export const $canShowHdr = atom(false);

/** Whether it draws the dots now, so the map leaves its own out. */
export const $hdrDraws = atom(false);

/** What the mode asks of the map's style: the plain map in black, and names dimmed to sit over the light, or none. */
export const $hdrStyle = computed([$hdrDraws, $hdrLook], (isDrawn, { isNight, hasNames, hasClearNames }) => ({
  isNight: isDrawn && isNight,
  hasDimNames: isDrawn && hasClearNames,
  hasNames: !isDrawn || hasNames,
}));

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
