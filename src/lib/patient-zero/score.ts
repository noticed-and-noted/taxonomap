/** How well a game went: the most of the world it held, what to call that, and the line worth repeating. */
import { yearOf } from './calendar';
import { WIN_SHARE } from './game';
import { yearsText } from './news';
import { countryName, countryPlaces } from './territory';
import type { Conquest, Game, Table } from './types';

/** What an invader is called once it has held this much of its world. */
const RANKS = [
  { from: WIN_SHARE, name: 'Ruler of the planet' },
  { from: 0.5, name: 'Scourge' },
  { from: 0.3, name: 'Plague' },
  { from: 0.15, name: 'Pest' },
  { from: 0.05, name: 'Nuisance' },
  { from: 0, name: 'Stowaway' },
] as const;

/** The most of the world it held at once. */
export const peakShare = (game: Game): number => Math.max(0, ...game.shares);

/** The year it held the most. */
export const peakYear = (game: Game): number => yearOf(game.shares.indexOf(peakShare(game)) + 1);

/** Its rank, by the most it held. */
export const rankOf = (share: number): string => RANKS.find(({ from }) => share >= from)!.name;

/** A share of the world as a whole percentage, never 0 for something. */
export const percentText = (share: number): string =>
  share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`;

/** The largest country that fell, or undefined if none did. */
function largestConquest(game: Game, table: Table): Conquest | undefined {
  const sizes = new Map([...countryPlaces(table.world)].map(([code, places]) => [countryName(code), places.length]));
  return game.countries.toSorted((left, right) => sizes.get(right.name)! - sizes.get(left.name)!)[0];
}

const countReached = (game: Game, { world }: Table) =>
  new Set(world.places.filter((_place, index) => game.since[index]! >= 0).map(({ country }) => country)).size;

/** What it did, after its name: "conquered Australia in 12 years". */
export function boast(game: Game, table: Table): string {
  if (game.ending === 'planet') return `took over the planet in ${yearsText(game.turn)}`;
  const largest = largestConquest(game, table);
  if (largest) return `conquered ${largest.name} in ${yearsText(largest.took)}`;
  const reached = countReached(game, table);
  if (game.ending === 'wiped') return `lasted ${yearsText(game.turn)}`;
  return reached === 1 ? 'never left home' : `reached ${reached} countries`;
}

/** The headline of a finished game. */
export const headline = (game: Game, table: Table): string => `${game.name} ${boast(game, table)}`;
