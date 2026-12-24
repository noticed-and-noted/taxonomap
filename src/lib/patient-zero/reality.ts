/** A finished game against the real invasion: where the real one has been recorded, and which countries list it. */
import type { IntroducedRange } from '~/lib/species/introduced';
import { countryName } from './territory';
import type { Game, Table } from './types';

/** Places reached in the game and in the real world. */
export interface Overlap {
  both: number;
  onlyYours: number;
  onlyReal: number;
}

/** Counts the places each of the two invasions reached. */
export function overlap(game: Game, { world, invader }: Table): Overlap {
  const count = { both: 0, onlyYours: 0, onlyReal: 0 };
  world.records[invader.id].forEach((turn, index) => {
    const [isReal, isYours] = [turn >= 0, game.since[index]! >= 0];
    if (isReal && isYours) count.both += 1;
    else if (isYours) count.onlyYours += 1;
    else if (isReal) count.onlyReal += 1;
  });
  return count;
}

/** The countries of a finished game, set against the real one's. */
export interface CountryCheck {
  /** Countries on the board where the real one is listed as introduced, and how many of those the game reached. */
  introduced: number;
  matched: number;
  invasive: number;
  /** Countries reached where the real one is neither listed nor recorded. */
  firsts: string[];
}

/** Compares countries with GRIIS's list of where the real one was introduced. */
export function checkCountries(game: Game, { world, invader }: Table, range: IntroducedRange): CountryCheck {
  const codesWhere = (isIn: (index: number) => boolean) =>
    new Set(world.places.filter((_place, index) => isIn(index)).map(({ country }) => country));
  const board = codesWhere(() => true);
  const yours = codesWhere((index) => game.since[index]! >= 0);
  const recorded = codesWhere((index) => world.records[invader.id][index]! >= 0);
  const introduced = range.introduced.filter((code) => board.has(code));
  return {
    introduced: introduced.length,
    matched: introduced.filter((code) => yours.has(code)).length,
    invasive: range.invasive.filter((code) => board.has(code)).length,
    firsts: [...yours].filter((code) => !recorded.has(code) && !range.introduced.includes(code)).map(countryName),
  };
}
