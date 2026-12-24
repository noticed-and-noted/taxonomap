/** The shape a traveller is in, and what that does to its travel, its meals and its escapes. */
import { powersOf } from './powers';
import type { Game, Journey } from './types';

const FULL = 100;
/** Energy above the heavy mark that makes it as heavy as it gets. */
const HEAVY_SPAN = 30;
const HEAVY_COST = 0.35;
const HEAVY_ESCAPE = 0.18;
/** Tiredness above which each step costs more, and what being worn out adds to it. */
export const WEARY_FROM = 50;
const WEARY_COST = 0.5;
const TIRED_CATCH = 0.2;
const TIRED_ESCAPE = 0.2;
/** Too little extra weight to mention. */
const SLIGHT = 0.1;
/** Too tired to push on any further. */
export const SPENT = 70;
/** Share of the danger left when others are watching too. */
export const COVER = 0.6;

type Shape = Pick<Game, 'energy' | 'tired' | 'gift' | 'lessons'>;

/** How heavy its reserves make it, 0 to 1. */
export const heaviness = (game: Shape): number =>
  Math.max(0, Math.min(1, (game.energy - powersOf(game).heavyFrom) / HEAVY_SPAN));

const weariness = ({ tired }: Shape): number => Math.max(0, (tired - WEARY_FROM) / (FULL - WEARY_FROM));

/** What its weight and tiredness make of each step's cost: 1 when neither tells. */
export const loadOn = (game: Shape): number => (1 + HEAVY_COST * heaviness(game)) * (1 + WEARY_COST * weariness(game));

/** What its shape adds to the chance of a catch: less than nothing when it is tired. */
export const catchingShape = (game: Shape): number => powersOf(game).catching - (TIRED_CATCH * game.tired) / FULL;

/** What its shape adds to the chance of an escape. */
export const escapeShape = (game: Shape): number =>
  powersOf(game).escape - HEAVY_ESCAPE * heaviness(game) - (TIRED_ESCAPE * game.tired) / FULL;

/** Something about the traveller's shape worth telling the player. */
export interface Condition {
  label: string;
  note: string;
}

const percent = (share: number) => `${Math.round(share * FULL)}%`;

/** What is telling on the traveller now, in words. */
export function conditions(game: Game, journey: Journey): Condition[] {
  const found: Condition[] = [];
  const heavy = heaviness(game);
  if (heavy > SLIGHT) {
    const note = `Travel costs ${percent(heavy * HEAVY_COST)} more, escapes are ${percent(heavy * HEAVY_ESCAPE)} harder.`;
    found.push({ label: 'Heavy', note });
  }
  if (game.tired >= WEARY_FROM) {
    const misses = percent((TIRED_CATCH * game.tired) / FULL);
    const cost = percent(WEARY_COST * weariness(game));
    const limit = game.tired >= SPENT ? ' Too tired to push on.' : '';
    found.push({ label: 'Tired', note: `Meals and escapes are ${misses} harder, travel costs ${cost} more.${limit}` });
  }
  if (game.company > 0) {
    const { word, lift } = journey.company!;
    const saving = lift < 1 ? `, travel ${percent(1 - lift)} cheaper` : '';
    const note = `Hunters are ${percent(1 - COVER)} less likely, food is easier to find but shared${saving}. They leave if you turn back, wait or push on.`;
    found.push({ label: `In a ${word} of ${game.company + 1}`, note });
  }
  return found;
}
