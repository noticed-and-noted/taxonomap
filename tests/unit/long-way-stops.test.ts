/** The Long Way's longer game: when to leave a stop, what shape it leaves in, who comes along and what it learns. */
import { conditions, escapeShape, heaviness, loadOn } from '~/lib/long-way/condition';
import { learn, newGame, setOff, spendStop, travel, type Table } from '~/lib/long-way/game';
import { grid } from '~/lib/long-way/grid';
import { journeyOf } from '~/lib/long-way/journeys';
import { lessonOffers, LESSONS, powersOf } from '~/lib/long-way/powers';
import { progress } from '~/lib/long-way/score';
import { riskNow, stopOptions } from '~/lib/long-way/stop';
import { keepsCompany, startCell, tripsFrom, windOn, type Trip } from '~/lib/long-way/travel';
import type { Game } from '~/lib/long-way/types';
import { everywhere, plainTable, plainWorld, realTable, run } from './helpers/long-way';

const fish = everywhere({ key: 1, ease: 1 });
const hunter = everywhere({ key: 2, english: 'Great skua', role: 'hunter', value: 3 });
const ALL_YEAR = 0b1111_1111_1111;
/** A sea where its own kind is everywhere. */
function sociable(table: Table): Table {
  const kin = new Map(grid().map((cell) => [cell.index, ALL_YEAR]));
  return { ...table, wildlife: { ...table.wildlife, kin } };
}
const stopped = (table: Table, changes: Partial<Game> = {}): Game => {
  const game = run(table, { phase: 'stop', ...changes });
  return { ...game, options: stopOptions(game, table.journey, table.world, table.wildlife) };
};
const optionOf = (game: Game, kind: string) => game.options.findIndex((option) => option.kind === kind);
const tripsOf = (game: Game, table: Table): Trip[] => [...tripsFrom(game, table.journey, table.world).values()];
/** The trip that goes furthest towards the end without pushing on, or by pushing on. */
function onwards(game: Game, table: Table, isPushed = false): Trip {
  const far = (trip: Trip) => progress(table.journey, game.cell, trip.cell);
  return tripsOf(game, table)
    .filter((trip) => trip.isPushed === isPushed)
    .reduce((best, trip) => (far(trip) > far(best) ? trip : best));
}

describe('a stop with time to spend', () => {
  it('begins the run with a chance to feed, and ends when the traveller says so', () => {
    const table = plainTable('tern', [fish]);
    const game = newGame(table, 7, 'Pip', 'wings');
    expect(game).toMatchObject({ phase: 'stop', turn: 0, day: 0 });
    const rested = spendStop(game, table, optionOf(game, 'rest'));
    expect(rested).toMatchObject({ phase: 'stop', day: table.journey.stopDays });
    expect(setOff(rested, table)).toMatchObject({ phase: 'roam', options: [], result: null });
    const roaming = run(table);
    expect(setOff(roaming, table)).toBe(roaming);
  });

  it('draws more risk with each meal, less in company or after a rest', () => {
    const table = plainTable('tern', [fish, hunter]);
    const risk = (changes: Partial<Game>) => riskNow(run(table, changes), table.journey, table.wildlife);
    expect(risk({ notice: 2 })).toBeGreaterThan(risk({ notice: 1 }));
    expect(risk({ notice: 1 })).toBeGreaterThan(risk({}));
    expect(risk({ company: 9 })).toBeLessThan(risk({}));
    expect(risk({ notice: 99 })).toBe(0.9);
    const quiet = plainTable('tern', [fish]);
    const watched = stopped(quiet, { notice: 2, tired: 60 });
    expect(spendStop(watched, quiet, optionOf(watched, 'rest'))).toMatchObject({ notice: 1, tired: 25 });
  });

  it('gets better at what it has caught before', () => {
    const table = plainTable('tern', [everywhere({ ease: 0.5 })]);
    const [fresh, skilled] = [{}, { 1: 9 }].map((practice) => stopped(table, { practice }).options[0]!);
    expect(skilled!.chance).toBeCloseTo(fresh!.chance + 0.15);
    expect(skilled!.note).toContain('know how');
  });

  it('runs out of season if it dawdles', () => {
    const table = plainTable('tern', [fish]);
    const late = stopped(table, { day: 124 });
    expect(spendStop(late, table, 0).ending).toEqual({ kind: 'late' });
    expect(spendStop(late, table, optionOf(late, 'rest')).ending).toEqual({ kind: 'late' });
  });

  it('goes straight on where there is nowhere to stop', () => {
    const table = plainTable('godwit');
    const flown = travel(run(table, { seed: 3, used: ['doze', 'storm'] }), table, onwards(run(table), table).cell);
    expect(flown.phase).toBe('roam');
  });
});

describe('the shape it is in', () => {
  const shape = (changes: Partial<Game>) => run(plainTable('tern'), changes);

  it('pays for too much weight, and for tiredness', () => {
    expect(heaviness(shape({ energy: 70 }))).toBe(0);
    expect(heaviness(shape({ energy: 100 }))).toBe(1);
    expect(loadOn(shape({ energy: 60 }))).toBe(1);
    expect(loadOn(shape({ energy: 100 }))).toBeCloseTo(1.35);
    expect(loadOn(shape({ energy: 60, tired: 100 }))).toBeCloseTo(1.5);
    expect(escapeShape(shape({ energy: 100, tired: 50 }))).toBeCloseTo(-0.28);
  });

  it('says what is telling on it', () => {
    const tell = (id: 'tern' | 'humpback', changes: Partial<Game>) =>
      conditions(run(plainTable(id), changes), journeyOf(id)).map(({ label, note }) => `${label}: ${note}`);
    expect(tell('tern', { energy: 60 })).toEqual([]);
    const [heavy, tired, flock] = tell('tern', { energy: 100, tired: 60, company: 11 });
    expect(heavy).toContain('Travel costs 35% more');
    expect(tired).toMatch(/^Tired: .* 10% more\.$/);
    expect(flock).toMatch(/^In a flock of 12: .*6% cheaper/);
    const [spent, pod] = tell('humpback', { energy: 60, tired: 80, company: 1 });
    expect(spent).toContain('Too tired to push on');
    expect(pod).not.toContain('cheaper');
  });

  it('cannot push on when spent, and is hurt when worn out', () => {
    const table = plainTable('tern');
    expect(tripsOf(run(table, { tired: 70 }), table).some((trip) => trip.isPushed)).toBe(false);
    const weary = run(table, { tired: 60 });
    const worn = travel(weary, table, onwards(weary, table, true).cell);
    expect(worn).toMatchObject({ tired: 100, health: 2 });
    const last = { ...weary, health: 1 };
    expect(travel(last, table, onwards(last, table, true).cell).ending).toEqual({ kind: 'lost', to: 'exhaustion' });
  });
});

describe('company', () => {
  const table = sociable(plainTable('tern', [fish]));

  it('can be joined where others were recorded, by animals that travel together', () => {
    const game = stopped(table);
    const joined = spendStop(game, table, optionOf(game, 'join'));
    expect(joined.company).toBeGreaterThan(4);
    expect(joined).toMatchObject({ patience: 3, phase: 'stop' });
    expect(optionOf(joined, 'join')).toBe(-1);
    expect(joined.diary.at(-1)!.weight).toBe(2);
    const again = spendStop({ ...game, diary: joined.diary }, table, optionOf(game, 'join'));
    expect(again.diary.at(-1)!.weight).toBe(1);
    expect(optionOf(stopped(sociable(plainTable('leatherback', [fish]))), 'join')).toBe(-1);
  });

  it('shares the food, and leaves when kept waiting', () => {
    const game = stopped(table, { company: 8, patience: 2, energy: 40 });
    expect(game.options[0]!.energy).toBe(17);
    const first = spendStop(game, table, optionOf(game, 'rest'));
    expect(first).toMatchObject({ company: 8, patience: 1 });
    const second = spendStop(first, table, optionOf(first, 'rest'));
    expect(second.company).toBe(0);
    expect(second.result!.text).toBe('Pip rested. The flock left without Pip.');
  });

  it('comes along on the way there, but not back, waiting or pushing on', () => {
    const game = run(table, { company: 8, patience: 1 });
    const along = onwards(game, table);
    expect(travel(game, table, along.cell)).toMatchObject({ company: 8, patience: 3 });
    const pushed = travel(game, table, onwards(game, table, true).cell);
    expect(pushed.company).toBe(0);
    expect(pushed.diary.map((entry) => entry.text)).toContain('Pip went its own way, without the flock.');
    expect(keepsCompany(table.journey, game.cell, tripsOf(game, table)[0]!)).toBe(false);
  });
});

describe('lessons', () => {
  it('come a fifth of the way there, and last', () => {
    const table = realTable('tern');
    const start = startCell(table.journey);
    const nearly = grid().find((cell) => {
      const covered = progress(table.journey, start, cell.index);
      return covered > 0.18 && covered < 0.2;
    })!;
    const game = run(table, { cell: nearly.index, path: [start], energy: 90 });
    const taught = travel(game, table, onwards(game, table).cell);
    expect(taught.phase).toBe('lesson');
    expect(taught.offers).toHaveLength(3);
    expect(learn(taught, table, 9)).toBe(taught);
    const learnt = learn(taught, table, 1);
    expect(learnt.lessons).toEqual([taught.offers[1]]);
    expect(learnt.phase).not.toBe('lesson');
    expect(learn(game, table, 0)).toBe(game);
  });

  it('offers only what helps', () => {
    const turtle = plainTable('leatherback');
    for (let seed = 0; seed < 40; seed++) {
      const offers = lessonOffers(run(turtle, { seed, lessons: ['slippery'] }), turtle.journey);
      expect(offers).toHaveLength(3);
      for (const useless of ['gliding', 'good-company', 'slippery']) expect(offers).not.toContain(useless);
    }
  });

  it('adds up with the gift', () => {
    expect(powersOf({ gift: 'luck', lessons: ['slippery', 'reserves'] })).toMatchObject({
      escape: 0.24,
      heavyFrom: 85,
    });
    expect(powersOf({ gift: 'wings', lessons: [] })).toMatchObject({ step: 0.88, escape: 0 });
    expect(powersOf({ gift: 'eyes', lessons: LESSONS.map(({ id }) => id) })).toMatchObject({
      catching: 0.12,
      share: 1,
    });
  });
});

describe('the wind ahead', () => {
  it('tells what waiting would bring, where wind matters', () => {
    const table = plainTable('tern', [], plainWorld({ weather: { north: -20 } }));
    const game = run(table);
    const trip = onwards(game, table);
    expect(windOn(game, table, trip)).toBeGreaterThan(5);
    expect(windOn(game, table, trip, 1)).not.toBe(windOn(game, table, trip));
    expect(windOn(game, table, tripsOf(game, table)[0]!)).toBeNull();
    const whale = plainTable('humpback');
    expect(windOn(run(whale), whale, onwards(run(whale), whale))).toBeNull();
  });
});
