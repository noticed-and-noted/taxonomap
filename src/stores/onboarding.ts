/**
 * First-visit onboarding: whether the guided tours (the map's, and Analyse's) have been seen, remembered per browser.
 */
import { atom } from 'nanostores';
import { $panel } from './explorer';

const TOUR_KEY = 'tour-seen';
const ANALYSE_TOUR_KEY = 'analyse-tour-seen';
const STORED_TRUE = '1';

const isBrowser = typeof window !== 'undefined';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage unavailable (private mode, blocked): treated as a first visit.
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage unavailable: progress lasts for this page view only. */
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage unavailable: the change lasts for this page view only. */
  }
}

/** Whether this browser has finished or skipped the tour. */
export const $tourSeen = atom(isBrowser && read(TOUR_KEY) === STORED_TRUE);
/** Whether this browser has finished or skipped Analyse's own tour. */
export const $analyseTourSeen = atom(isBrowser && read(ANALYSE_TOUR_KEY) === STORED_TRUE);
/** True while the tour is on screen. */
export const $tourOpen = atom(false);

/** Close the tour for good (finished or skipped). */
export function finishTour(): void {
  $tourOpen.set(false);
  $tourSeen.set(true);
  write(TOUR_KEY, STORED_TRUE);
}

/** Close Analyse's tour for good (finished or skipped). */
export function finishAnalyseTour(): void {
  $tourOpen.set(false);
  $analyseTourSeen.set(true);
  write(ANALYSE_TOUR_KEY, STORED_TRUE);
}

/** Show both tours again (from Settings), closing the phone filters sheet they would sit behind. */
export function restartTour(): void {
  remove(TOUR_KEY);
  remove(ANALYSE_TOUR_KEY);
  $analyseTourSeen.set(false);
  if ($panel.get() === 'filters') $panel.set('none');
  $tourSeen.set(false);
}
