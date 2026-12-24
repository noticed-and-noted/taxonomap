/** The game's years: it starts in 1900 and each turn is three of them, up to today's world to compare with. */

export const FIRST_YEAR = 1900;
export const YEARS_PER_TURN = 3;
/** The turn after which the game is over: 2026. */
export const LAST_TURN = 42;

/** The year a turn starts in. */
export const yearOf = (turn: number): number => FIRST_YEAR + turn * YEARS_PER_TURN;
