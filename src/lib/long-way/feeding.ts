/** What can be done at a stop. Each thing takes days, and feeding draws notice, so a stop is a question of when to go. */
import { monthOn } from './calendar';
import { encounter, sentenceName } from './encounters';
import { powersOf } from './powers';
import { chance } from './random';
import { companyHere, FULL_HEALTH, hasKin, REST, visitor } from './stop';
import { feel, settle, toRoam, toStop, write, type Table } from './turn';
import type { Game, StopOption } from './types';

/** Chance that a rest mends a wound. */
const MEND_CHANCE = 0.6;
const MISS_COST = 2;
/** Things a flock waits for at each stop. */
export const PATIENCE = 3;

/** Lies low: it wears off tiredness, and a wound may mend. */
function rest(game: Game, option: StopOption): Game {
  const isMending = game.health < FULL_HEALTH && chance(game.seed, game.turn, game.deeds, 'mend') < MEND_CHANCE;
  const text = isMending ? '{name} rested, and a wound mended.' : '{name} rested.';
  const rested = feel(game, { text, energy: option.energy, health: isMending ? 1 : 0 }, 'plain');
  const tired = Math.max(0, game.tired - Math.round(REST * powersOf(game).resting));
  return write({ ...rested, tired, notice: Math.max(0, game.notice - 1) }, text, isMending ? 1 : 0, 'plain');
}

function join(game: Game, { journey }: Table): Game {
  const company = companyHere(game);
  const text = `{name} joined a ${journey.company!.word} of ${company} ${journey.crowd}.`;
  const joined = { ...game, company, patience: PATIENCE + powersOf(game).patience };
  return write(
    feel(joined, { text }, 'good'),
    text,
    game.diary.some((entry) => entry.text.includes(' joined a ')) ? 1 : 2,
    'good',
  );
}

/** Tries for something to eat. */
function feed(game: Game, { world }: Table, option: StopOption, isCaught: boolean): Game {
  const food = option.kind === 'food' ? sentenceName(option.label) : 'something nobody has named here';
  const text = `{name} ${isCaught ? 'fed on' : 'missed'} ${food} in ${world.name(game.cell)}.`;
  const fed = feel(game, { text, energy: isCaught ? option.energy : -MISS_COST }, isCaught ? 'good' : 'bad');
  const key = option.speciesKey;
  const isNew = isCaught && key !== undefined && !game.eaten.includes(key);
  const after: Game = {
    ...fed,
    notice: game.notice + powersOf(game).notice,
    plate: isCaught ? [...game.plate, key ?? 0] : game.plate,
    practice:
      isCaught && key !== undefined ? { ...game.practice, [key]: (game.practice[key] ?? 0) + 1 } : game.practice,
    eaten: isNew ? [...game.eaten, key] : game.eaten,
    met: isNew ? [...new Set([...game.met, key])] : game.met,
  };
  return write(after, text, isNew ? 1 : 0, isCaught ? 'good' : 'plain');
}

/** Whoever turned up while it fed, if anyone did. */
function meet(before: Game, fed: Game, table: Table, caught: StopOption | null): Game | null {
  const { journey, wildlife } = table;
  const guest = visitor(before, journey, wildlife);
  const isAmongKin = before.company > 0 || hasKin(wildlife, before.cell, monthOn(journey, before.day));
  const meeting = guest && encounter(fed, journey, guest, caught, isAmongKin);
  if (!meeting) return null;
  return { ...fed, phase: 'event', options: [], happening: meeting, met: [...new Set([...fed.met, guest.key])] };
}

/** The others go once they have waited long enough. */
function tryPatience(game: Game, { journey }: Table, wasInCompany: boolean): Game {
  if (!wasInCompany) return game;
  if (game.patience > 1) return { ...game, patience: game.patience - 1 };
  const text = `The ${journey.company!.word} left without {name}.`;
  const left = write({ ...game, company: 0, patience: 0 }, text, 1, 'plain');
  return { ...left, result: { ...game.result!, text: `${game.result!.text} ${text.replaceAll('{name}', game.name)}` } };
}

/** Spends some of the stop on the option at `index`: food may escape, and somebody may be watching. */
export function spendStop(game: Game, table: Table, index: number): Game {
  const option = game.options[index];
  if (game.phase !== 'stop' || !option) return game;
  const spent: Game = { ...game, day: game.day + table.journey.stopDays, deeds: game.deeds + 1 };
  if (option.kind === 'join') return toStop(join(spent, table), table);
  if (option.kind === 'rest') return toStop(tryPatience(rest(spent, option), table, game.company > 0), table);
  const isCaught = chance(game.seed, game.turn, game.cell, game.deeds, 'catch', index) < option.chance;
  const fed = feed(spent, table, option, isCaught);
  // Too weak or too late to go on: whoever was watching has missed its chance.
  const settled = settle(fed, table);
  if (settled.ending) return settled;
  return meet(game, fed, table, isCaught ? option : null) ?? toStop(tryPatience(fed, table, game.company > 0), table);
}

/** Leaves the stop to choose where next. */
export const setOff = (game: Game, table: Table): Game =>
  game.phase === 'stop' ? toRoam({ ...game, result: null }, table) : game;
