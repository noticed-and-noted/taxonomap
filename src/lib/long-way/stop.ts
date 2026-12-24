/** What there is to eat, and to fear, where the traveller has stopped. */
import { hasMonth, monthOn } from './calendar';
import { chance, shuffled } from './random';
import type { Game, Journey, Species, StopOption, Wildlife, World } from './types';

/** Food on offer at once. */
const CARDS = 3;
/** Food recorded here, but not in this month, is a worse bet. */
const OTHER_MONTH_EASE = 0.65;
/** Digits in the count of records below which a cell is uncharted: under 100 records of anything, ever. */
export const UNCHARTED_DIGITS = 2;
/** Each turn in the same place leaves less to eat. */
const LEFT_AFTER_STAY = 0.8;
const KIN_HELP = 0.08;
const EYES_HELP = 0.12;
const BEST_CHANCE = 0.95;
const BLIND = { chance: 0.5, energy: 18 };
const SCRAPS = { chance: 0.4, energy: 12 };
const REST_ENERGY = 5;
/** Land in a cell (of 9) that still leaves some sea to fish. */
const ALL_LAND = 9;

/** Whether the traveller can find food in a cell of this kind at all. */
export const canFeed = (journey: Journey, world: World, cell: number): boolean =>
  journey.feedsOn === 'sea' ? world.land[cell]! < ALL_LAND : world.land[cell]! > 0;

/** Whether hardly anyone has recorded anything in a cell. */
export const isUncharted = (world: World, cell: number): boolean => world.effort[cell]! <= UNCHARTED_DIGITS;

/** The species of a kind recorded in a cell in a month. */
export const presentIn = (wildlife: Wildlife, role: Species['role'], cell: number, month: number): Species[] =>
  wildlife.species.filter((species) => species.role === role && hasMonth(species.months.get(cell), month));

/** Whether the traveller's own kind was recorded in a cell in a month. */
export const hasKin = (wildlife: Wildlife, cell: number, month: number): boolean =>
  hasMonth(wildlife.kin.get(cell), month);

/** How good a cell's larder is in a month: how many kinds of its food were recorded there. */
export const larder = (journey: Journey, world: World, wildlife: Wildlife, cell: number, month: number): number =>
  canFeed(journey, world, cell) ? presentIn(wildlife, 'food', cell, month).length : 0;

/** The chance of meeting trouble while feeding in a cell, 0 to 1. */
export function danger(wildlife: Wildlife, cell: number, month: number): number {
  const trouble = ['hunter', 'thief'] as const;
  const weight = trouble
    .flatMap((role) => presentIn(wildlife, role, cell, month))
    .reduce((sum, species) => sum + species.value, 0);
  const alone = Math.min(0.42, weight * 0.035);
  return hasKin(wildlife, cell, month) ? alone * 0.75 : alone;
}

/** A danger in a word. */
export function dangerWord(risk: number): 'Quiet' | 'Watchful' | 'Dangerous' {
  if (risk < 0.12) return 'Quiet';
  return risk < 0.27 ? 'Watchful' : 'Dangerous';
}

function foodOption(game: Game, species: Species, isSeason: boolean, help: number): StopOption {
  const ease = species.ease * (isSeason ? 1 : OTHER_MONTH_EASE);
  return {
    kind: 'food',
    label: species.english,
    note: isSeason ? 'Recorded here this month' : 'Recorded here, in other months',
    chance: Math.min(BEST_CHANCE, ease + help),
    energy: Math.round(species.value * LEFT_AFTER_STAY ** game.stays),
    speciesKey: species.key,
  };
}

/** What to try when nothing it eats was recorded here. */
function guessOption(game: Game, world: World, help: number): StopOption {
  const isBlank = isUncharted(world, game.cell);
  const odds = isBlank ? BLIND : SCRAPS;
  return {
    kind: 'blind',
    label: isBlank ? 'Search the blank' : 'Search for scraps',
    note: isBlank
      ? 'Fewer than 100 records of anything here, ever. That may say more about people than about food.'
      : 'Plenty has been recorded here, but nothing you eat.',
    chance: odds.chance + help,
    energy: Math.round(odds.energy * LEFT_AFTER_STAY ** game.stays),
  };
}

/** The ways to spend this stop: up to three foods, or a guess where there are none, and always a rest. */
export function stopOptions(game: Game, journey: Journey, world: World, wildlife: Wildlife): StopOption[] {
  const month = monthOn(journey, game.day);
  const canRest = world.land[game.cell]! > 0 || journey.floats;
  const rest: StopOption = {
    kind: 'rest',
    label: 'Lie low',
    note: canRest ? 'No risk. A quiet night can mend a wound.' : 'Nowhere to land. Just keep going.',
    chance: 1,
    energy: canRest ? REST_ENERGY : 0,
  };
  if (!canFeed(journey, world, game.cell)) return [rest];
  const help = (game.gift === 'eyes' ? EYES_HELP : 0) + (hasKin(wildlife, game.cell, month) ? KIN_HELP : 0);
  const inSeason = presentIn(wildlife, 'food', game.cell, month);
  const others = wildlife.species.filter(
    (species) => species.role === 'food' && species.months.has(game.cell) && !inSeason.includes(species),
  );
  const order = (list: Species[]) => shuffled(list, game.seed, game.turn, game.cell, 'food');
  const foods = [
    ...order(inSeason).map((species) => foodOption(game, species, true, help)),
    ...order(others).map((species) => foodOption(game, species, false, help)),
  ].slice(0, CARDS);
  return [...(foods.length ? foods : [guessOption(game, world, help)]), rest];
}

/** Who turns up while the traveller feeds, if anyone. */
export function visitor(game: Game, journey: Journey, wildlife: Wildlife): Species | undefined {
  const month = monthOn(journey, game.day);
  if (chance(game.seed, game.turn, game.cell, 'visitor') >= danger(wildlife, game.cell, month)) return undefined;
  const around = [
    ...presentIn(wildlife, 'hunter', game.cell, month),
    ...presentIn(wildlife, 'thief', game.cell, month),
  ].flatMap((species) => Array.from({ length: species.value }, () => species));
  return shuffled(around, game.seed, game.turn, game.cell, 'who')[0];
}
