/** What the papers say after each turn: a few lines, the biggest story first. */
import { capitalise } from '~/lib/format';
import { hash } from '~/lib/long-way/random';
import { yearOf, YEARS_PER_TURN } from './calendar';
import { noticeLevel, WORLD_STEPS } from './response';
import { countryName, heldCountries } from './territory';
import type { Conquest, Game, Landing, NewsItem, NewsTone, Table } from './types';

const MOST_ITEMS = 4;

/** Things that happened in the world, by the turn they fall in. */
const HISTORY: readonly (readonly [year: number, text: string])[] = [
  [1914, 'The Panama Canal opens. Two oceans for the price of one.'],
  [1919, 'The first aeroplanes cross the Atlantic. No room for luggage, yet.'],
  [1956, 'A ship sails from Newark with 58 steel boxes on deck: the first modern container ship.'],
  [1969, 'People walk on the Moon. You are not on the passenger list.'],
  [1992, 'At the Earth Summit in Rio, countries sign up to keep species like you out.'],
  [2004, 'A treaty tells ships to clean their ballast water.'],
  [2016, 'New Zealand says it will be rid of rats, stoats and possums by 2050.'],
];

const pick = (game: Game, purpose: string, lines: readonly string[]): string =>
  lines[hash(game.seed, game.turn, purpose) % lines.length]!;

const item = (tone: NewsTone, text: string): NewsItem => ({ tone, text: capitalise(text) });

/** How long something took, in years. */
export const yearsText = (turns: number): string => `${Math.max(1, turns) * YEARS_PER_TURN} years`;

function fallNews(before: Game, after: Game): NewsItem[] {
  const isNew = (earlier: readonly Conquest[]) => (conquest: Conquest) => !earlier.includes(conquest);
  return [
    ...after.continents
      .filter(isNew(before.continents))
      .map(({ name, took }) => item('good', `${name} has fallen. It took you ${yearsText(took)}.`)),
    ...after.countries
      .filter(isNew(before.countries))
      .map(({ name, took }) => item('good', `${name} is yours, ${yearsText(took)} after you landed.`)),
  ];
}

function landingNews(game: Game, table: Table, { to, outcome, isStray }: Landing): NewsItem {
  const port = table.world.ports.find(({ id }) => id === to)!.name;
  const { plural } = table.invader;
  if (outcome === 'caught') return item('bad', `Inspectors in ${port} open a crate and close it again, quickly.`);
  if (outcome === 'lost') return item('bad', `The stowaways bound for ${port} didn’t make it.`);
  if (isStray) return item('good', `Nobody sent them, but there are ${plural} in ${port}.`);
  const lines = [
    `Something is living behind the warehouses in ${port}.`,
    `Dockers in ${port} report “a few” ${plural}.`,
    `${capitalise(plural)} seen in ${port}. “Rather sweet,” says the harbourmaster.`,
    `${port} has new residents. They didn’t fill in the form.`,
  ];
  return item('good', pick(game, to, lines));
}

function worldNews(before: Game, after: Game, { invader }: Table): NewsItem[] {
  const steps = WORLD_STEPS.filter(({ from }) => before.alarm < from && after.alarm >= from).map(({ name }) =>
    item('bad', `The world is worried. ${name}.`),
  );
  if (after.hunters.length <= before.hunters.length) return steps;
  return [...steps, item('bad', `${invader.hunter} are let loose where you are thickest.`)];
}

function countryNews(before: Game, after: Game, { world, invader }: Table): NewsItem[] {
  const now = heldCountries(after, world);
  const cleared = [...heldCountries(before, world)].filter((country) => !now.has(country));
  const fighting = [...now].filter(
    (country) => noticeLevel(before, country) !== 'fighting' && noticeLevel(after, country) === 'fighting',
  );
  return [
    ...cleared.map((country) => item('bad', `${countryName(country)} is free of ${invader.plural}, and proud of it.`)),
    ...fighting.map((country) =>
      item(
        'bad',
        pick(after, country, [
          `${countryName(country)} declares war on you.`,
          `${countryName(country)} appoints a minister for ${invader.plural}.`,
          `${countryName(country)} is paying a bounty for each of you.`,
        ]),
      ),
    ),
  ];
}

function quietNews(game: Game): NewsItem {
  return item(
    'plain',
    pick(game, 'quiet', [
      'Nothing about you in the papers. Good.',
      'A quiet few years. You used them to multiply.',
      'Page seven: a gardener has complained.',
    ]),
  );
}

/** The news of the turn between two states of a game. */
export function tellNews(before: Game, after: Game, table: Table): NewsItem[] {
  const history = HISTORY.filter(([year]) => year >= yearOf(before.turn) && year < yearOf(after.turn)).map(
    ([year, text]) => item('plain', `${year}: ${text}`),
  );
  const items = [
    ...fallNews(before, after),
    ...after.landings.map((landing) => landingNews(after, table, landing)),
    ...worldNews(before, after, table),
    ...countryNews(before, after, table),
    ...history,
  ];
  return items.length ? items.slice(0, MOST_ITEMS) : [quietNews(after)];
}
