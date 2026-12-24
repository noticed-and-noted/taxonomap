/** What there is to eat, and to fear, where the traveller has stopped. */
import { hasMonth, monthOn } from './calendar';
import { catchingShape, COVER } from './condition';
import { powersOf } from './powers';
import { chance, shuffled } from './random';
import type { Game, Journey, Species, StopOption, Wildlife, World } from './types';

/** Food on offer at once. */
const CARDS = 3;
export const FULL_HEALTH = 3;
/** Digits in the count of records below which a cell is uncharted: under 100 records of anything, ever. */
export const UNCHARTED_DIGITS = 2;
/** Each meal in the same place leaves less there, and less again of the same thing. */
const LEFT_AFTER_MEAL = 0.92;
const LEFT_OF_SAME = 0.75;
/** Others of its kind show where the food is, and more so in company. */
const KIN_HELP = 0.08;
const COMPANY_HELP = 0.14;
/** Each earlier catch of a kind makes the next likelier, up to a point. */
const PRACTICE_HELP = 0.05;
const MOST_PRACTICE = 3;
const WORST_CHANCE = 0.1;
const BEST_CHANCE = 0.95;
/** Share of a cell's danger the first meal meets, and what each notice drawn adds. */
const FIRST_RISK = 0.5;
const NOTICE_RISK = 0.9;
const MOST_RISK = 0.9;
const BLIND = { chance: 0.5, energy: 18 };
const SCRAPS = { chance: 0.4, energy: 12 };
const REST_ENERGY = 3;
/** Tiredness a rest takes off. */
export const REST = 35;
const SMALLEST_COMPANY = 5;
const COMPANY_SPREAD = 40;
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

/** The chance that somebody turns up at the next meal: more with each one, less in company. */
export function riskNow(game: Game, journey: Journey, wildlife: Wildlife): number {
  const around = danger(wildlife, game.cell, monthOn(journey, game.day)) * (game.company > 0 ? COVER : 1);
  return Math.min(MOST_RISK, around * (FIRST_RISK + NOTICE_RISK * game.notice));
}

/** What a helping gives here, after what has been eaten and shared. */
function helping(game: Game, energy: number, key: number): number {
  const same = game.plate.filter((eaten) => eaten === key).length;
  const share = game.company > 0 ? powersOf(game).share : 1;
  return Math.round(energy * share * LEFT_AFTER_MEAL ** (game.plate.length - same) * LEFT_OF_SAME ** same);
}

const odds = (chance: number) => Math.max(WORST_CHANCE, Math.min(BEST_CHANCE, chance));

/** What every meal at a stop has in common. */
interface Setting {
  help: number;
  risk: number;
}

function foodOption(game: Game, species: Species, isSeason: boolean, { help, risk }: Setting): StopOption {
  const practice = PRACTICE_HELP * Math.min(MOST_PRACTICE, game.practice[species.key] ?? 0);
  const season = isSeason ? 'Recorded here this month' : 'Recorded here, in other months';
  return {
    kind: 'food',
    label: species.english,
    note: practice ? `${season}. You know how to catch it.` : season,
    chance: odds(species.ease * (isSeason ? 1 : powersOf(game).offSeason) + help + practice),
    energy: helping(game, species.value, species.key),
    risk,
    speciesKey: species.key,
  };
}

/** What to try when nothing it eats was recorded here. */
function guessOption(game: Game, world: World, { help, risk }: Setting): StopOption {
  const isBlank = isUncharted(world, game.cell);
  const guess = isBlank ? BLIND : SCRAPS;
  return {
    kind: 'blind',
    label: isBlank ? 'Search the blank' : 'Search for scraps',
    note: isBlank
      ? 'Fewer than 100 records of anything here, ever. That may say more about people than about food.'
      : 'Plenty has been recorded here, but nothing you eat.',
    chance: odds(guess.chance + help),
    energy: helping(game, guess.energy, 0),
    risk,
  };
}

/** Up to three foods, or a guess where there are none; nothing where it can't feed at all. */
function meals(game: Game, journey: Journey, world: World, wildlife: Wildlife): StopOption[] {
  if (!canFeed(journey, world, game.cell)) return [];
  const month = monthOn(journey, game.day);
  const alone = hasKin(wildlife, game.cell, month) ? KIN_HELP : 0;
  const setting = {
    help: catchingShape(game) + (game.company > 0 ? COMPANY_HELP : alone),
    risk: riskNow(game, journey, wildlife),
  };
  const inSeason = presentIn(wildlife, 'food', game.cell, month);
  const others = wildlife.species.filter(
    (species) => species.role === 'food' && species.months.has(game.cell) && !inSeason.includes(species),
  );
  const order = (list: Species[]) => shuffled(list, game.seed, game.turn, game.cell, 'food');
  const foods = [
    ...order(inSeason).map((species) => foodOption(game, species, true, setting)),
    ...order(others).map((species) => foodOption(game, species, false, setting)),
  ].slice(0, CARDS);
  return foods.length ? foods : [guessOption(game, world, setting)];
}

/** How many others are here to travel with. */
export const companyHere = (game: Game): number =>
  SMALLEST_COMPANY + Math.floor(chance(game.seed, game.turn, game.cell, 'company') * COMPANY_SPREAD);

const SAFE = { chance: 1, risk: 0, energy: 0 };

/** The ways to spend some of this stop. None means there is nowhere to stop: open sea, for those that can't use it. */
export function stopOptions(game: Game, journey: Journey, world: World, wildlife: Wildlife): StopOption[] {
  const options = meals(game, journey, world, wildlife);
  if (world.land[game.cell]! > 0 || journey.floats) {
    const rest = Math.round(REST * powersOf(game).resting);
    const mends = game.health < FULL_HEALTH ? ' It may mend a wound.' : '';
    const note = `Tiredness −${rest}, and less notice.${mends}`;
    options.push({ ...SAFE, kind: 'rest', label: 'Rest', note, energy: REST_ENERGY });
  }
  const hasOthers = hasKin(wildlife, game.cell, monthOn(journey, game.day));
  if (journey.company && hasOthers && game.company === 0) {
    const note = `${companyHere(game)} ${journey.crowd} going your way. Safer, and good at finding food, but you share it.`;
    options.push({ ...SAFE, kind: 'join', label: `Join a ${journey.company.word}`, note });
  }
  return options;
}

/** Who turns up while the traveller feeds, if anyone. */
export function visitor(game: Game, journey: Journey, wildlife: Wildlife): Species | undefined {
  const month = monthOn(journey, game.day);
  if (chance(game.seed, game.turn, game.cell, game.deeds, 'visitor') >= riskNow(game, journey, wildlife)) {
    return undefined;
  }
  const around = [
    ...presentIn(wildlife, 'hunter', game.cell, month),
    ...presentIn(wildlife, 'thief', game.cell, month),
  ].flatMap((species) => Array.from({ length: species.value }, () => species));
  return shuffled(around, game.seed, game.turn, game.cell, game.deeds, 'who')[0];
}
