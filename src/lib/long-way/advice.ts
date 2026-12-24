/** A few ways to go worth considering, for a first-time player, a keyboard or a small screen. */
import { monthOn } from './calendar';
import { kmToGo } from './score';
import { larder } from './stop';
import type { Table } from './game';
import type { Trip } from './travel';
import type { Game } from './types';

/** A suggested cell and why. */
export interface Advice {
  label: 'Nearest the end' | 'Most to eat' | 'Easiest progress' | 'Push on';
  cell: number;
}

const highest = (trips: readonly Trip[], score: (trip: Trip) => number): Trip =>
  trips.reduce((top, trip) => (score(trip) > score(top) ? trip : top));

/** Suggestions for this turn, each a different cell. */
export function advise(game: Game, { journey, world, wildlife }: Table, trips: ReadonlyMap<number, Trip>): Advice[] {
  const moves = [...trips.values()].filter((trip) => trip.steps.length > 0 && !trip.isPushed);
  const pushes = [...trips.values()].filter((trip) => trip.isPushed);
  if (moves.length === 0) return [];
  const month = monthOn(journey, game.day);
  const gain = (trip: Trip) => kmToGo(journey, game.cell) - kmToGo(journey, trip.cell);
  // Among equally good larders, the one further along the way.
  const meal = (trip: Trip) => larder(journey, world, wildlife, trip.cell, month) + gain(trip) / 1000;
  const advice: Advice[] = [
    { label: 'Nearest the end', cell: highest(moves, gain).cell },
    { label: 'Most to eat', cell: highest(moves, meal).cell },
    { label: 'Easiest progress', cell: highest(moves, (trip) => gain(trip) / trip.cost).cell },
    ...(pushes.length ? [{ label: 'Push on', cell: highest(pushes, gain).cell } as const] : []),
  ];
  return advice.filter(({ cell }, index) => advice.findIndex((other) => other.cell === cell) === index);
}
