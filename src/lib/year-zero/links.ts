/** Where a Year Zero answer leads: the same species in Analyse's Spread, on the real map. */
import { LAST_YEAR, type SpreadPuzzle } from './puzzles';

/** The most years Analyse shows at once, and how many of them come after the year guessed. */
const YEARS_SHOWN = 30;
const YEARS_AFTER = 10;
/** The world's width at zoom 0 and the width the link frames the place for, in px. */
const WORLD_PX = 512;
const FRAME_PX = 700;

/** A link to Spread for the species, framed on the puzzle's place and stopped at its year. */
export function spreadLink({ key, box }: SpreadPuzzle, stopYear: number): string {
  const [west, south, east, north] = box;
  const last = Math.min(LAST_YEAR, stopYear + YEARS_AFTER);
  const zoom = Math.log2((FRAME_PX / WORLD_PX) * (360 / (east - west)));
  const view = [((west + east) / 2).toFixed(2), ((south + north) / 2).toFixed(2), zoom.toFixed(1)].join(',');
  const years = `${last - YEARS_SHOWN + 1}-${last}`;
  return `/?analyse=1&ak=${key}&av=spread&ayr=${years}&ay=${stopYear}&view=${view}`;
}
