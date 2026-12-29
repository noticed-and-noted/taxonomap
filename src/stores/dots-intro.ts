/** Dots' title screen: shown the first time a browser comes to Dots, and not over a view or dot that a link leads to. */
import { atom, computed } from 'nanostores';
import { $mode } from './mode';

const SEEN_KEY = 'dots-intro-seen';
const STORED_TRUE = '1';
/** A link with any of these is to somewhere in Dots. */
const PLACE_KEYS = ['view', 'hex'];

const isBrowser = typeof window !== 'undefined';

function wasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === STORED_TRUE;
  } catch {
    // Storage unavailable (private mode, blocked): treated as a first visit.
    return false;
  }
}

/** Whether the page opened on a link to a place in Dots; read once, as the map writes its own view to the address. */
function isLinkedPlace(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('dots') && PLACE_KEYS.some((key) => params.has(key));
}

const $isDone = atom(!isBrowser || wasSeen() || isLinkedPlace());

/** Whether the title screen is over the map. */
export const $dotsIntroOpen = computed([$mode, $isDone], (mode, isDone) => mode === 'dots' && !isDone);

/** Puts the title screen away for good. */
export function finishDotsIntro(): void {
  $isDone.set(true);
  try {
    localStorage.setItem(SEEN_KEY, STORED_TRUE);
  } catch {
    /* Storage unavailable: it stays away for this page view only. */
  }
}
