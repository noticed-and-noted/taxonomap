/** How the world fights back: countries notice, search ships and kill, and in the end let an enemy loose. */
import { cellDistanceKm, grid } from '~/lib/long-way/grid';
import { FIRST_YEAR, LAST_TURN, yearOf, YEARS_PER_TURN } from './calendar';
import { countryPlaces, heldCountries, worldShare } from './territory';
import type { Game, Table } from './types';

export type NoticeLevel = 'calm' | 'watching' | 'fighting';

const FULL_NOTICE = 100;
const WATCHING_FROM = 30;
const FIGHTING_FROM = 65;

/** What the world does once its alarm passes each mark. */
export const WORLD_STEPS = [
  { from: 25, name: 'Ports search every ship' },
  { from: 50, name: 'Countries warn each other' },
  { from: 75, name: 'A natural enemy is let loose' },
] as const;

/** Chances that a stowaway is found. */
const FOUND_ALWAYS = 0.05;
const FOUND_WATCHING = 0.2;
const FOUND_FIGHTING = 0.4;
const FOUND_WORLDWIDE = 0.12;
const MOST_FOUND = 0.85;

const NOTICE_RATE = 24;
const FORGET_RATE = 6;
/** Warned by the others, a country starts out this alert. */
const WARNED_NOTICE = 20;
/** What the world could do in 1900 against what it can now. */
const FIRST_MEANS = 0.45;
const LAST_MEANS = 1.6;
/** Lying low, it is noticed and killed less. */
const LOW_NOTICE = 0.15;
const LOW_CONTROL = 0.5;
const NIGHT_SHIFT = 0.65;
/** Control's reach in a country: so many cells' worth of killing, and more with each cell held. */
const CONTROL_BASE = 1;
const CONTROL_PER_CELL = 0.14;
const RESISTANCE = 0.6;
const ALARM_PACE = 0.3;
const ALARM_FROM_SHARE = 105;
const ALARM_PER_FIGHT = 1.1;

const HUNTERS_FROM = [75, 85, 95];
const HUNTER_REACH_KM = 1000;
const HUNTER_BITE = 0.55;
const SURVIVORS_BITE = 0.35;

/** What the world's means against an invader have grown to, by the year. */
const meansIn = (turn: number) =>
  FIRST_MEANS + ((LAST_MEANS - FIRST_MEANS) * (yearOf(turn) - FIRST_YEAR)) / (LAST_TURN * YEARS_PER_TURN);

/** What a country is doing about it. */
export function noticeLevel(game: Game, country: string): NoticeLevel {
  const notice = game.notice[country] ?? 0;
  if (notice >= FIGHTING_FROM) return 'fighting';
  return notice >= WATCHING_FROM ? 'watching' : 'calm';
}

/** Whether the world has taken a step yet, from 0 to 2. */
export const hasStep = (alarm: number, step: 0 | 1 | 2): boolean => alarm >= WORLD_STEPS[step].from;

/** The chance that a country's ports find a stowaway. */
export function portWatch(game: Game, { invader }: Table, country: string): number {
  const level = noticeLevel(game, country);
  const local = { calm: 0, watching: FOUND_WATCHING, fighting: FOUND_FIGHTING }[level];
  const worldwide = hasStep(game.alarm, 0) ? FOUND_WORLDWIDE : 0;
  const found = (FOUND_ALWAYS + local + worldwide) * (1 - invader.stealth / 2);
  return Math.min(MOST_FOUND, found * (game.traits.includes('unseen') ? 0.5 : 1));
}

/** Each country's notice a turn on: up with how much of it is overrun, fading once it is gone. */
export function spreadWord(game: Game, table: Table, isLow: boolean): Record<string, number> {
  const { invader, world } = table;
  const shy = (1 - invader.stealth) * (game.traits.includes('night') ? NIGHT_SHIFT : 1) * (isLow ? LOW_NOTICE : 1);
  const floor = hasStep(game.alarm, 1) ? WARNED_NOTICE : 0;
  const notice: Record<string, number> = {};
  for (const [country, places] of countryPlaces(world)) {
    const crowd = places.reduce((sum, index) => sum + game.population[index]!, 0);
    const before = Math.max(floor, game.notice[country] ?? 0);
    const gain = crowd > 0 ? NOTICE_RATE * Math.sqrt(crowd / places.length) * shy * meansIn(game.turn) : 0;
    const after = Math.min(FULL_NOTICE, Math.max(floor, before + gain - (crowd > 0 && !isLow ? 0 : FORGET_RATE)));
    if (after > 0) notice[country] = after;
  }
  return notice;
}

/** What is left of a population after every country fighting it has done its worst, thinnest colonies first. */
export function control(game: Game, table: Table, isLow: boolean): number[] {
  const population = [...game.population];
  const strength =
    meansIn(game.turn) *
    (1 - table.invader.toughness) *
    (game.traits.includes('resistant') ? RESISTANCE : 1) *
    (isLow ? LOW_CONTROL : 1);
  for (const [country, places] of countryPlaces(table.world)) {
    if (noticeLevel(game, country) !== 'fighting') continue;
    const held = places.filter((index) => population[index]! > 0);
    let budget = (CONTROL_BASE + CONTROL_PER_CELL * held.length) * strength;
    for (const index of held.toSorted((left, right) => population[left]! - population[right]!)) {
      const killed = Math.min(budget, population[index]!);
      population[index]! -= killed;
      budget -= killed;
    }
  }
  return population;
}

/** The world's alarm a turn on, creeping towards what the invasion deserves. */
export function raiseAlarm(game: Game, table: Table): number {
  const fighting = [...heldCountries(game, table.world)].filter(
    (country) => noticeLevel(game, country) === 'fighting',
  ).length;
  const deserved = Math.min(FULL_NOTICE, worldShare(game, table) * ALARM_FROM_SHARE + fighting * ALARM_PER_FIGHT);
  return game.alarm + (deserved - game.alarm) * ALARM_PACE;
}

/** Where the enemies go next: each to the most crowded stretch of land no other is on. */
export function moveHunters(game: Game, { world }: Table): number[] {
  const count = HUNTERS_FROM.filter((from) => game.alarm >= from).length;
  const chosen: number[] = [];
  const crowds = world.places.map(({ neighbours }, index) => ({
    index,
    crowd: neighbours.reduce((sum, next) => sum + game.population[next]!, game.population[index]!),
  }));
  for (const { index, crowd } of crowds.toSorted((left, right) => right.crowd - left.crowd)) {
    if (chosen.length === count || crowd === 0) break;
    const isApart = chosen.every((other) => distance(world.places[other]!.cell, world.places[index]!.cell) > 3);
    if (isApart) chosen.push(index);
  }
  return chosen;
}

/** Rough distance between two cells, in reaches of an enemy. */
const distance = (first: number, second: number) => cellDistanceKm(first, second) / HUNTER_REACH_KM;

/** What is left after the enemies have fed. */
export function feedHunters(population: readonly number[], hunters: readonly number[], game: Game, table: Table) {
  if (hunters.length === 0) return [...population];
  const bite = game.traits.includes('survivors') ? SURVIVORS_BITE : HUNTER_BITE;
  const cells = hunters.map((hunter) => grid()[table.world.places[hunter]!.cell]!.index);
  return population.map((crowd, index) => {
    const { cell } = table.world.places[index]!;
    return crowd > 0 && cells.some((hunter) => distance(hunter, cell) < 1) ? crowd * (1 - bite) : crowd;
  });
}
