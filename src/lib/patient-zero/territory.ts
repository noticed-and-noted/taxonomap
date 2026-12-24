/** Who holds what: countries and continents, and how much of each has fallen. */
import { isHome } from './habitat';
import type { Conquest, Continent, Game, Table, World } from './types';

export const CONTINENT_NAMES: Readonly<Record<Continent, string>> = {
  EUROPE: 'Europe',
  AFRICA: 'Africa',
  ASIA: 'Asia',
  OCEANIA: 'Oceania',
  NORTH_AMERICA: 'North America',
  SOUTH_AMERICA: 'South America',
};

/** The share of a country or continent that must be held for it to have fallen. */
const FALLEN_SHARE = 0.75;
const CONTINENT_FALLEN_SHARE = 0.6;
/** Countries with fewer cells fall unremarked. */
const LEAST_CELLS = 3;

const THE = new Set(['AE', 'BS', 'CD', 'CF', 'DO', 'FO', 'GB', 'GM', 'KM', 'MV', 'NL', 'PH', 'SB', 'SC', 'US', 'CZ']);
const SHORT_NAMES: Readonly<Record<string, string>> = {
  CD: 'DR Congo',
  CG: 'the Republic of the Congo',
  HK: 'Hong Kong',
  MM: 'Myanmar',
  CZ: 'Czechia',
};
const namesByCode = new Intl.DisplayNames(['en-GB'], { type: 'region' });

/** A country's name as it reads in a sentence. */
export function countryName(code: string): string {
  if (SHORT_NAMES[code]) return SHORT_NAMES[code];
  const name = namesByCode.of(code)!;
  return THE.has(code) || name.endsWith('Islands') ? `the ${name}` : name;
}

/** The places of each country, or of each continent. */
function grouped(world: World, keyOf: (index: number) => string): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  world.places.forEach((_place, index) => {
    const group = groups.get(keyOf(index));
    if (group) group.push(index);
    else groups.set(keyOf(index), [index]);
  });
  return groups;
}

const byWorld = new WeakMap<World, { countries: Map<string, number[]>; continents: Map<string, number[]> }>();

function groupsOf(world: World) {
  const found = byWorld.get(world) ?? {
    countries: grouped(world, (index) => world.places[index]!.country),
    continents: grouped(world, (index) => world.places[index]!.continent),
  };
  byWorld.set(world, found);
  return found;
}

/** Every country's places. */
export const countryPlaces = (world: World): ReadonlyMap<string, readonly number[]> => groupsOf(world).countries;

export interface Holding {
  /** Places held, of those it could live in from the start. */
  held: number;
  all: number;
  share: number;
}

function holdingOf(game: Game, table: Table, places: readonly number[]): Holding {
  const home = places.filter((index) => isHome(table, index));
  const held = home.filter((index) => game.population[index]! > 0).length;
  return { held, all: home.length, share: home.length ? held / home.length : 0 };
}

/** How much of the world it could live in it holds. */
export const worldShare = (game: Game, table: Table): number =>
  holdingOf(
    game,
    table,
    table.world.places.map((_place, index) => index),
  ).share;

/** How much of each continent it holds, leaving out those it could never live in. */
export function continentHoldings(game: Game, table: Table): { id: Continent; name: string; holding: Holding }[] {
  return (Object.keys(CONTINENT_NAMES) as Continent[]).flatMap((id) => {
    const holding = holdingOf(game, table, groupsOf(table.world).continents.get(id) ?? []);
    return holding.all ? [{ id, name: CONTINENT_NAMES[id], holding }] : [];
  });
}

/** Codes of the countries it lives in now. */
export function heldCountries(game: Game, world: World): Set<string> {
  return new Set(world.places.filter((_place, index) => game.population[index]! > 0).map((place) => place.country));
}

/** The first turn any of these places was reached. */
function reachedAt(game: Game, places: readonly number[]): number {
  return Math.min(...places.map((index) => game.since[index]!).filter((turn) => turn >= 0));
}

function newlyFallen(
  game: Game,
  table: Table,
  groups: ReadonlyMap<string, readonly number[]>,
  rule: { share: number; least: number; before: readonly Conquest[]; nameOf: (key: string) => string },
): Conquest[] {
  const homeland = table.world.ports.find((port) => port.id === game.start)!;
  return [...groups].flatMap(([key, places]) => {
    const name = rule.nameOf(key);
    if (rule.before.some((conquest) => conquest.name === name)) return [];
    // Filling the country it comes from is not a conquest.
    if (key === homeland.country) return [];
    const { held, share } = holdingOf(game, table, places);
    if (held < rule.least || share < rule.share) return [];
    return [{ name, turn: game.turn, took: game.turn - reachedAt(game, places) }];
  });
}

/** Countries and continents that have fallen since they were last counted. */
export function conquests(game: Game, table: Table): { countries: Conquest[]; continents: Conquest[] } {
  const { countries, continents } = groupsOf(table.world);
  return {
    countries: newlyFallen(game, table, countries, {
      ...{ share: FALLEN_SHARE, least: LEAST_CELLS, before: game.countries, nameOf: countryName },
    }),
    continents: newlyFallen(game, table, continents, {
      ...{ share: CONTINENT_FALLEN_SHARE, least: LEAST_CELLS, before: game.continents },
      nameOf: (key) => CONTINENT_NAMES[key as Continent],
    }),
  };
}
