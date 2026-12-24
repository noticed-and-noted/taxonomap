/** A game from its first stowaway to its end. Each choice takes a game and returns the next; nothing is changed. */
import { chance, shuffled } from '~/lib/long-way/random';
import { LAST_TURN } from './calendar';
import { eventOf, nextEvent } from './events';
import { fits } from './habitat';
import { invaderOf } from './invaders';
import { tellNews } from './news';
import { control, feedHunters, moveHunters, raiseAlarm, spreadWord } from './response';
import { colonySize, sailAll } from './ships';
import { spreadOverLand } from './spread';
import { conquests, countryPlaces, heldCountries, worldShare } from './territory';
import type { Effect, EndingKind, Game, InvaderId, Landing, Table, World } from './types';

/** The share of the world it could live in that counts as all of it. */
export const WIN_SHARE = 0.7;
const FIRST_POINTS = 6;
const FIRST_POPULATION = 0.6;
/** Points for a turn: some for nothing, and more for a larger empire. */
const POINTS_A_TURN = 1;
const POINTS_FOR_CROWD = 0.38;
const POINTS_FOR_COUNTRY = 1;
const POINTS_FOR_CONQUEST = 3;
const POINTS_FOR_CONTINENT = 10;
const FULL_NOTICE = 100;

/** The table to play an invader's game on. */
export const tableFor = (world: World, id: InvaderId): Table => ({ world, invader: invaderOf(id) });

/** A new game: one colony, in one port, in 1900. */
export function newGame({ world, invader }: Table, start: string, seed: number, name = invader.nickname): Game {
  const home = world.ports.find((port) => port.id === start)!.place;
  return {
    ...{
      invader: invader.id,
      name,
      seed,
      start,
      turn: 0,
      points: FIRST_POINTS,
      traits: [],
      acts: [],
      isSwarming: false,
      notice: {},
      alarm: 0,
    },
    population: world.places.map((_place, index) => (index === home ? FIRST_POPULATION : 0)),
    since: world.places.map((_place, index) => (index === home ? 0 : -1)),
    ...{ hunters: [], countries: [], continents: [], shares: [], landings: [] },
    news: [{ tone: 'plain', text: 'Nobody has heard of you yet.' }],
    ...{ event: null, seenEvents: [], ending: null },
  };
}

/** Founds a colony at each port a stowaway reached. */
function found(population: readonly number[], landings: readonly Landing[], game: Game, { world }: Table): number[] {
  const landed = new Set(landings.filter(({ outcome }) => outcome === 'landed').map(({ to }) => to));
  const places = new Set(world.ports.filter(({ id }) => landed.has(id)).map(({ place }) => place));
  return population.map((crowd, index) => (places.has(index) ? Math.max(crowd, colonySize(game)) : crowd));
}

/** Notes when each place was first reached. */
const withArrivals = (game: Game): Game => ({
  ...game,
  since: game.since.map((turn, index) => (turn < 0 && game.population[index]! > 0 ? game.turn : turn)),
});

function income(before: Game, after: Game, { world }: Table): number {
  const crowd = after.population.reduce((sum, one) => sum + one, 0);
  const known = heldCountries(before, world);
  const reached = [...heldCountries(after, world)].filter((country) => !known.has(country)).length;
  return Math.round(
    POINTS_A_TURN +
      Math.sqrt(crowd) * POINTS_FOR_CROWD +
      reached * POINTS_FOR_COUNTRY +
      (after.countries.length - before.countries.length) * POINTS_FOR_CONQUEST +
      (after.continents.length - before.continents.length) * POINTS_FOR_CONTINENT,
  );
}

function endingOf(game: Game, share: number): EndingKind | null {
  if (game.population.every((crowd) => crowd === 0)) return 'wiped';
  if (share >= WIN_SHARE) return 'planet';
  return game.turn >= LAST_TURN ? 'time' : null;
}

/** Works out what a turn's changes add up to: what has fallen, what it earned, the news, and whether it is over. */
function settle(before: Game, moved: Game, table: Table): Game {
  const arrived = withArrivals(moved);
  const fallen = conquests(arrived, table);
  const counted: Game = {
    ...arrived,
    countries: [...arrived.countries, ...fallen.countries],
    continents: [...arrived.continents, ...fallen.continents],
  };
  const share = worldShare(counted, table);
  const next = {
    ...counted,
    points: counted.points + income(before, counted, table),
    shares: [...counted.shares, share],
  };
  const ending = endingOf(next, share);
  const event = ending ? null : nextEvent(next, table);
  return { ...next, ending, event, news: tellNews(before, next, table) };
}

/** What a player decides for a turn: the ships to board, and whether to lie low. */
export interface Orders {
  aboard: readonly string[];
  isLow: boolean;
}

/** Plays the three years of a turn. */
export function playTurn(game: Game, table: Table, { aboard, isLow }: Orders): Game {
  if (game.ending || game.event) return game;
  const landings = sailAll(game, table, aboard);
  const spread = { ...game, population: spreadOverLand(game, table, isLow) };
  const fought = control(spread, table, isLow);
  const fed = feedHunters(fought, game.hunters, game, table);
  const moved: Game = {
    ...{ ...game, turn: game.turn + 1, isSwarming: false, landings },
    population: found(fed, landings, game, table),
  };
  const noticed = { ...moved, notice: spreadWord(moved, table, isLow) };
  const alarmed = { ...noticed, alarm: raiseAlarm(noticed, table) };
  return settle(game, { ...alarmed, hunters: moveHunters(alarmed, table) }, table);
}

/** Thins the country where it is densest. */
function culled(game: Game, table: Table, share: number): readonly number[] {
  const crowds = [...countryPlaces(table.world).values()].map((places) => ({
    places,
    crowd: places.reduce((sum, index) => sum + game.population[index]!, 0),
  }));
  const [densest] = crowds.toSorted((left, right) => right.crowd - left.crowd);
  const hit = new Set(densest!.places);
  return game.population.map((crowd, index) => (hit.has(index) ? crowd * (1 - share) : crowd));
}

/** Founds colonies at ports it could live in and hasn't reached. */
function landed(game: Game, table: Table, count: number): readonly number[] {
  const land = fits(table, game.traits);
  const open = table.world.ports.filter(({ place }) => game.population[place] === 0 && land[place]! > 0);
  const places = shuffled(open, game.seed, game.turn, 'landing').slice(0, count);
  const reached = new Set(places.map(({ place }) => place));
  return game.population.map((crowd, index) => (reached.has(index) ? colonySize(game) : crowd));
}

function applied(game: Game, table: Table, effect: Effect): Game {
  const thinned = effect.cull ? { ...game, population: culled(game, table, effect.cull) } : game;
  const spread = effect.landings ? { ...thinned, population: landed(thinned, table, effect.landings) } : thinned;
  const change = effect.notice ?? 0;
  const notice = Object.entries(game.notice).map(([country, before]) => [
    country,
    Math.max(0, Math.min(FULL_NOTICE, before + change)),
  ]);
  return withArrivals({ ...spread, notice: Object.fromEntries(notice), points: game.points + (effect.points ?? 0) });
}

/** Takes one of an event's two choices. */
export function decide(game: Game, table: Table, index: 0 | 1): Game {
  if (!game.event) return game;
  const { id, choices } = eventOf(game.event);
  const { chance: odds = 1, good, bad } = choices[index];
  const effect = bad && chance(game.seed, game.turn, id, index) >= odds ? bad : good;
  const next = applied(game, table, effect);
  const tone = effect === bad ? 'bad' : 'good';
  return { ...next, event: null, seenEvents: [...game.seenEvents, id], news: [{ tone, text: effect.text }] };
}
