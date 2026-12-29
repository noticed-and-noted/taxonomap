/** How much of the screen the map has: the window filled (fullscreen), and the app's panels and buttons hidden. Neither outlasts the visit. */
import { atom } from 'nanostores';

/** Whether everything over the map but its credits is hidden. */
export const $isMapOnly = atom(false);

/** Whether the page fills the screen, however the viewer got there. */
export const $isFullscreen = atom(false);

/** Whether the browser can fill the screen with a page; Safari on an iPhone can't. */
export const canGoFullscreen = (): boolean => document.fullscreenEnabled === true;

/** Fills the screen, or leaves it. `$isFullscreen` follows once the browser has. */
export async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // The browser said no (a policy, say): the page stays as it is, and so does the switch.
  }
}

/**
 * Keeps `$isFullscreen` in step with the browser, whose own keys leave fullscreen too, until stopped.
 * @returns Stops it.
 */
export function followFullscreen(): () => void {
  const sync = () => $isFullscreen.set(document.fullscreenElement !== null);
  sync();
  document.addEventListener('fullscreenchange', sync);
  return () => document.removeEventListener('fullscreenchange', sync);
}

/**
 * Acts on the map's own keys: F for fullscreen, H to hide the controls or show them.
 * @returns Whether the key was one of them.
 */
export function pressViewKey({ key, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  // With a modifier they are the browser's: find, hide.
  if (ctrlKey || metaKey || altKey) return false;
  const pressed = key.toLowerCase();
  if (pressed === 'h') $isMapOnly.set(!$isMapOnly.get());
  else if (pressed === 'f' && canGoFullscreen()) void toggleFullscreen();
  else return false;
  return true;
}
