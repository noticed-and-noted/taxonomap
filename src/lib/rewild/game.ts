/**
 * A run of 50 years, as a list of moves. Each move is one character, and the whole valley can be worked out again from
 * its seed and its moves: that is how a run is saved, shared and checked.
 */
import { happeningIn, type Effect, type Happening } from './events';
import { nextYear, standings, TOO_FEW, type Standing, type Year } from './ecology';
import { KIND_RULES } from './kinds';
import { LAND, type Species } from './types';
import type { Valley } from './valleys';
import { asSubject, inWords, thrivingNews } from './words';

export const LAST_YEAR = 50;
/** How long the valley is watched after its keeper leaves. */
export const YEARS_ALONE = 50;
const FIRST_MONEY = 50;
const YEARLY_MONEY = 4;
/** What each species living in the valley brings in a year, from people who come to see it. */
const MONEY_PER_SPECIES = 0.15;
const RELEASED = 0.15;
export const CULL_COST = 4;
const CULLED = 0.5;
/** More than any run needs: 50 years, a choice in each, and plenty of releases. */
export const MOST_MOVES = 600;

const WAIT = '.';
const RELEASES = 'abcdefghijklmnopqrstuvwxyz';
const CULLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CHOICES = '01';

/** What a game is played on. */
export interface Table {
  valley: Valley;
  cast: readonly Species[];
}

export type NewsKind = 'back' | 'lost' | 'common' | 'event';

export interface News {
  year: number;
  kind: NewsKind;
  text: string;
}

export interface Game {
  seed: number;
  name: string;
  moves: string;
  year: number;
  money: number;
  now: Year;
  standing: readonly Standing[];
  /** The valley at the end of every year so far, from year 0. */
  history: readonly Year[];
  news: readonly News[];
  /** A choice that has to be made before the next year. */
  choice: Happening | null;
}

/** The move that lets a year pass. */
export const wait = (): string => WAIT;
/** The move that releases a species. */
export const release = (place: number): string => RELEASES[place]!;
/** The move that halves a species. */
export const cull = (place: number): string => CULLS[place]!;
/** The move that answers a choice. */
export const choose = (option: number): string => CHOICES[option]!;

/** A dead valley. */
export function newGame({ valley, cast }: Table, seed: number, name: string): Game {
  const now = { numbers: cast.map(() => 0), land: valley.land };
  return {
    ...{ seed, name, moves: '', year: 0, money: FIRST_MONEY, now, news: [], choice: null },
    standing: cast.map(() => 'gone'),
    history: [now],
  };
}

/** Whether the 50 years are up. */
export const isOver = (game: Game): boolean => game.year >= LAST_YEAR && !game.choice;

/** How many species are living in the valley. */
export const livingIn = ({ numbers }: Year): number => numbers.filter((number) => number > 0).length;

/** What next year will bring in. */
export const incomeOf = (game: Game): number => YEARLY_MONEY + Math.round(livingIn(game.now) * MONEY_PER_SPECIES);

const withNews = (game: Game, kind: NewsKind, text: string): Game => ({
  ...game,
  news: [...game.news, { year: game.year, kind, text }],
});

/** Puts changed numbers or land in place of this year's. */
function settle(game: Game, now: Year, { cast }: Table): Game {
  const before = game.history.at(-2) ?? now;
  return { ...game, now, standing: standings(cast, before, now), history: [...game.history.slice(0, -1), now] };
}

function releaseSpecies(game: Game, table: Table, place: number): Game | null {
  const species = table.cast[place];
  if (!species || game.money < KIND_RULES[species.kind].cost) return null;
  const numbers = game.now.numbers.map((number, index) => (index === place ? Math.min(1, number + RELEASED) : number));
  const isBack = game.now.numbers[place] === 0;
  const paid = { ...game, money: game.money - KIND_RULES[species.kind].cost };
  const next = settle(paid, { ...game.now, numbers }, table);
  return isBack ? withNews(next, 'back', `${asSubject(species)} came back.`) : next;
}

function cullSpecies(game: Game, table: Table, place: number): Game | null {
  if (!game.now.numbers[place] || game.money < CULL_COST) return null;
  const numbers = game.now.numbers.map((number, index) => {
    if (index !== place) return number;
    return number * CULLED < TOO_FEW ? 0 : number * CULLED;
  });
  const next = settle({ ...game, money: game.money - CULL_COST }, { ...game.now, numbers }, table);
  return numbers[place] === 0
    ? withNews(next, 'lost', `The last ${inWords(table.cast[place]!)} were moved away.`)
    : next;
}

/** What an event says, with the species it is about in place. */
export const toldOf = (text: string, subject: Species | null): string =>
  text.replaceAll('{name}', subject ? inWords(subject) : 'animals');

function applyEffect(game: Game, table: Table, { place, subject, rule }: Happening, effect: Effect): Game {
  const numbers = game.now.numbers.map((number, index) => {
    const share = (effect.kinds?.[table.cast[index]!.kind] ?? 1) * (index === place ? (effect.subject ?? 1) : 1);
    const left = Math.min(1, number * share);
    return left < TOO_FEW ? 0 : left;
  });
  const land = { ...game.now.land };
  for (const part of LAND) land[part] = Math.max(0, Math.min(1, land[part] + (effect.land?.[part] ?? 0)));
  const next = settle({ ...game, money: Math.max(0, game.money + (effect.money ?? 0)) }, { numbers, land }, table);
  return withNews({ ...next, choice: null }, 'event', `${rule.title}. ${toldOf(effect.told, subject)}`);
}

function makeChoice(game: Game, table: Table, option: number): Game | null {
  const effect = game.choice?.rule.effects[option];
  if (!game.choice || !effect || game.money + (effect.money ?? 0) < 0) return null;
  return tellLosses(applyEffect(game, table, game.choice, effect), table, game.now.numbers);
}

const CAUSES: Partial<Record<Standing, string>> = {
  hungry: ', with too little to eat',
  eaten: ', eaten to nothing',
  soil: ', on soil too poor',
  water: ' for want of water',
  shade: ' with nowhere to shelter',
};

/** Adds the news of what has died out since some earlier numbers, and why if its standing then says so. */
function tellLosses(
  game: Game,
  { cast }: Table,
  before: readonly number[],
  standingBefore: readonly Standing[] = [],
): Game {
  return cast.reduce((told, species, place) => {
    if (before[place] === 0 || game.now.numbers[place]! > 0) return told;
    const cause = CAUSES[standingBefore[place] ?? 'gone'] ?? '';
    return withNews(told, 'lost', `${asSubject(species)} died out${cause}.`);
  }, game);
}

function tellCommon(game: Game, { cast }: Table): Game {
  return cast.reduce((told, species, place) => {
    const isCommon = game.standing[place] === 'thriving';
    const text = thrivingNews(species);
    return isCommon && !game.news.some((news) => news.text === text) ? withNews(told, 'common', text) : told;
  }, game);
}

function passYear(game: Game, table: Table): Game | null {
  if (game.choice || game.year >= LAST_YEAR) return null;
  const { cast, valley } = table;
  const now = nextYear(cast, game.now, valley.land);
  const passed: Game = {
    ...game,
    year: game.year + 1,
    money: game.money + incomeOf(game),
    now,
    history: [...game.history, now],
  };
  const told = tellLosses(passed, table, game.now.numbers, game.standing);
  const settled = tellCommon({ ...told, standing: standings(cast, game.now, now) }, table);
  const scene = { valley: valley.id, hasWinter: valley.hasWinter, cast, ...now };
  const happening = happeningIn(scene, game.seed, settled.year);
  if (!happening) return settled;
  if (happening.rule.effects.length > 1) return { ...settled, choice: happening };
  return tellLosses(applyEffect(settled, table, happening, happening.rule.effects[0]), table, now.numbers);
}

/** Makes one move, or gives null if it isn't allowed. */
export function play(game: Game, table: Table, move: string): Game | null {
  const next = ((): Game | null => {
    if (move === WAIT) return passYear(game, table);
    if (CHOICES.includes(move)) return makeChoice(game, table, CHOICES.indexOf(move));
    if (game.choice || game.year >= LAST_YEAR) return null;
    if (RELEASES.includes(move)) return releaseSpecies(game, table, RELEASES.indexOf(move));
    return CULLS.includes(move) ? cullSpecies(game, table, CULLS.indexOf(move)) : null;
  })();
  return next && { ...next, moves: game.moves + move };
}

/** Plays a list of moves from the start, or gives null if any of them isn't allowed. */
export function replay(table: Table, seed: number, name: string, moves: string): Game | null {
  if (moves.length > MOST_MOVES) return null;
  let game: Game | null = newGame(table, seed, name);
  for (const move of moves) game = game && play(game, table, move);
  return game;
}

/** The valley year by year with nobody looking after it, from the end of a run. */
export function yearsAlone(game: Game, { cast, valley }: Table): Year[] {
  const years: Year[] = [];
  let now = game.now;
  for (let year = 0; year < YEARS_ALONE; year++) {
    now = nextYear(cast, now, valley.land);
    years.push(now);
  }
  return years;
}
