/** The Long Way's rules: moving, feeding, meetings, happenings, endings and scores. */
import { advise } from '~/lib/long-way/advice';
import { encounter, sentenceName, withArticle } from '~/lib/long-way/encounters';
import { decide, learn, newGame, setOff, spendStop, travel, type Table } from '~/lib/long-way/game';
import { grid } from '~/lib/long-way/grid';
import { happeningFor, settingOf, type Setting } from '~/lib/long-way/happenings';
import { JOURNEYS, journeyOf } from '~/lib/long-way/journeys';
import {
  daylightSeen,
  endCell,
  headline,
  kmToGo,
  kmTravelled,
  progress,
  scoreLines,
  scoreOf,
} from '~/lib/long-way/score';
import { danger, dangerWord, larder, stopOptions, visitor } from '~/lib/long-way/stop';
import { tellStory } from '~/lib/long-way/story';
import { exposure, goalCells, isOpen, startCell, tailwind, tripsFrom, weatherAt } from '~/lib/long-way/travel';
import type { Choice, Ending, Game, Happening } from '~/lib/long-way/types';
import { everywhere, plainTable, plainWorld, realTable, run } from './helpers/long-way';

const fish = everywhere({ key: 1 });
const hunter = everywhere({ key: 2, english: 'Great skua', role: 'hunter', value: 3 });
const thief = everywhere({ key: 3, english: 'Arctic skua', role: 'thief', value: 3 });

/** The first run, by seed, for which something holds. */
function firstRun(table: Table, changes: Partial<Game>, holds: (game: Game) => boolean): Game {
  for (let seed = 0; seed < 5000; seed++) {
    const game = run(table, { ...changes, seed });
    if (holds(game)) return game;
  }
  throw new Error('No seed does that');
}

const settledBy = (choice: Choice, extra: Partial<Happening> = {}): Partial<Game> => ({
  phase: 'event',
  happening: { id: 'test', title: 'Test', text: 'Test', choices: [choice], ...extra },
});

describe('travelling', () => {
  it('reaches further rings with more energy, and lets it stay put', () => {
    const table = plainTable('tern');
    const game = run(table);
    const trips = tripsFrom(game, table.journey, table.world);
    expect(trips.size).toBe(61);
    expect([...trips.values()].filter((trip) => !trip.isPushed)).toHaveLength(37);
    expect(trips.get(game.cell)).toMatchObject({ cost: 2, steps: [], tired: -15, isPushed: false });
    expect([...trips.values()].every((trip) => trip.isPushed === trip.steps.length > 3)).toBe(true);
  });

  it('costs less downwind than upwind', () => {
    const table = plainTable('tern', [], plainWorld({ weather: { north: -12 } }));
    const game = run(table);
    const { neighbours, lat } = grid()[game.cell]!;
    const trips = tripsFrom(game, table.journey, table.world);
    const south = neighbours.reduce((best, cell) => (grid()[cell]!.lat < grid()[best]!.lat ? cell : best));
    const north = neighbours.reduce((best, cell) => (grid()[cell]!.lat > grid()[best]!.lat ? cell : best));
    expect(grid()[south]!.lat).toBeLessThan(lat);
    expect(trips.get(south)!.cost).toBeLessThan(trips.get(north)!.cost);
    expect(tailwind({ east: 0, north: -5, celsius: 0 }, game.cell, south)).toBeGreaterThan(3);
  });

  it('is harder without the gift of stamina', () => {
    const table = plainTable('humpback');
    const [strong, plain] = (['wings', 'eyes'] as const).map((gift) =>
      Math.max(...[...tripsFrom(run(table, { gift }), table.journey, table.world).values()].map((trip) => trip.cost)),
    );
    expect(strong).toBeLessThan(plain!);
  });

  it('keeps whales off land and out of the ice, but not birds', () => {
    const [whale, tern] = [journeyOf('humpback'), journeyOf('tern')];
    const frozen = { ...plainWorld(), ice: new Map([[5, 0b1]]) };
    expect(isOpen(whale, plainWorld({ land: 9 }), 5, 1)).toBe(false);
    expect(isOpen(whale, frozen, 5, 1)).toBe(false);
    expect(isOpen(whale, frozen, 5, 2)).toBe(true);
    expect(isOpen(tern, plainWorld({ land: 9 }), 5, 1)).toBe(true);
  });

  it('charges for cold, heat and nowhere to land', () => {
    const swallow = journeyOf('swallow');
    const at = (celsius: number, land: number) =>
      exposure(swallow, plainWorld({ land }), 5, { east: 0, north: 0, celsius });
    expect(at(20, 9)).toBe(0);
    expect(at(-4, 9)).toBeCloseTo(4.5);
    expect(at(80, 9)).toBe(9);
    expect(at(20, 0)).toBe(7);
  });

  it('gives everyone on a seed the same weather', () => {
    const { journey, world } = plainTable('tern');
    const first = weatherAt({ seed: 1, turn: 2, day: 10 }, journey, world, 9);
    expect(weatherAt({ seed: 1, turn: 2, day: 10 }, journey, world, 9)).toEqual(first);
    expect(weatherAt({ seed: 2, turn: 2, day: 10 }, journey, world, 9)).not.toEqual(first);
  });

  it('refuses a cell out of reach or out of turn', () => {
    const table = plainTable('tern');
    const game = run(table);
    expect(travel(game, table, endCell(table.journey))).toBe(game);
    const stopped = run(table, { phase: 'stop' });
    expect(travel(stopped, table, stopped.cell)).toBe(stopped);
  });

  it('ends in the cells around the goal', () => {
    const table = plainTable('tern');
    const goal = endCell(table.journey);
    const game = run(table, { cell: goal });
    expect(travel(game, table, goal).ending).toEqual({ kind: 'arrived' });
    expect(goalCells(table.journey).size).toBe(19);
  });

  it('starves when the trip costs more than it has, and runs out of season', () => {
    const table = plainTable('tern');
    const game = run(table, { energy: 1 });
    expect(travel(game, table, game.cell).ending).toEqual({ kind: 'starved' });
    const late = run(table, { day: 124 });
    expect(travel(late, table, late.cell).ending).toEqual({ kind: 'late' });
  });

  it('notes the equator once', () => {
    const table = plainTable('tern');
    const north = grid().find((cell) => cell.lat > 0.5 && cell.neighbours.some((other) => grid()[other]!.lat < 0))!;
    const south = north.neighbours.find((other) => grid()[other]!.lat < 0)!;
    const crossed = travel(run(table, { cell: north.index }), table, south);
    expect(crossed.marks).toEqual(['equator']);
    expect(crossed.diary.at(-1)!.text).toBe('Pip crossed the equator.');
    const back = travel({ ...crossed, phase: 'roam', energy: 90 }, table, north.index);
    expect(back.marks).toEqual(['equator']);
  });
});

describe('advice', () => {
  it('points on, to food and downwind, without repeating a cell', () => {
    const table = realTable('swallow');
    const game = run(table);
    const trips = tripsFrom(game, table.journey, table.world);
    const advice = advise(game, table, trips);
    expect(advice[0]!.label).toBe('Nearest the end');
    expect(kmToGo(table.journey, advice[0]!.cell)).toBeLessThan(kmToGo(table.journey, game.cell));
    expect(new Set(advice.map(({ cell }) => cell)).size).toBe(advice.length);
  });

  it('has none where there is nowhere to go', () => {
    const table = plainTable('humpback', [], plainWorld({ land: 9 }));
    const game = run(table);
    expect(advise(game, table, tripsFrom(game, table.journey, table.world))).toEqual([]);
  });
});

describe('a stop', () => {
  it('offers three foods and a rest, less after each meal and less again of the same', () => {
    const table = plainTable(
      'tern',
      [1, 2, 3, 4].map((key) => everywhere({ key, english: `Fish ${key}` })),
    );
    const options = stopOptions(run(table), table.journey, table.world, table.wildlife);
    expect(options.map((option) => option.kind)).toEqual(['food', 'food', 'food', 'rest']);
    expect(options[0]).toMatchObject({ energy: 20, note: 'Recorded here this month' });
    expect(options[0]!.chance).toBeCloseTo(0.6);
    const plate = [options[0]!.speciesKey!];
    const second = stopOptions(run(table, { plate }), table.journey, table.world, table.wildlife);
    expect(second.slice(0, 2).map((option) => option.energy)).toEqual([15, 18]);
  });

  it('gives worse odds for food recorded in other months, better with sharp eyes and company', () => {
    const start = startCell(journeyOf('tern'));
    const table = plainTable('tern', [everywhere({ months: new Map([[start, 0b1]]) })]);
    const [option] = stopOptions(run(table), table.journey, table.world, table.wildlife);
    expect(option!.note).toContain('other months');
    expect(option!.chance).toBeCloseTo(0.39);
    const helped = { ...table.wildlife, kin: new Map([[start, 0b1000_0000]]) };
    const [better] = stopOptions(run(table, { gift: 'eyes' }), table.journey, table.world, helped);
    expect(better!.chance).toBeCloseTo(0.59);
  });

  it('guesses where nothing it eats was recorded', () => {
    const blank = plainTable('tern', [], plainWorld({ effort: 1 }));
    expect(stopOptions(run(blank), blank.journey, blank.world, blank.wildlife)[0]!.label).toBe('Search the blank');
    const known = plainTable('tern');
    expect(stopOptions(run(known), known.journey, known.world, known.wildlife)[0]!.label).toBe('Search for scraps');
  });

  it('has nothing to eat, or nowhere to land, in the wrong place', () => {
    const inland = plainTable('tern', [fish], plainWorld({ land: 9 }));
    expect(larder(inland.journey, inland.world, inland.wildlife, 5, 8)).toBe(0);
    const atSea = plainTable('swallow', [fish]);
    expect(stopOptions(run(atSea), atSea.journey, atSea.world, atSea.wildlife)).toEqual([]);
  });

  it('weighs danger by who was recorded there, less in company', () => {
    const { wildlife } = plainTable('tern', [hunter, thief]);
    const alone = danger(wildlife, 5, 8);
    expect(alone).toBeCloseTo(0.21);
    expect(danger({ ...wildlife, kin: new Map([[5, 0b1000_0000]]) }, 5, 8)).toBeLessThan(alone);
    expect([0, 0.2, 0.4].map(dangerWord)).toEqual(['Quiet', 'Watchful', 'Dangerous']);
  });
});

describe('spending a stop', () => {
  const table = plainTable('tern', [fish]);
  const stopped = (game: Game, from = table): Game => ({
    ...game,
    phase: 'stop',
    options: stopOptions(game, from.journey, from.world, from.wildlife),
  });

  it('eats what it catches, once in the list of kinds', () => {
    const caught = firstRun(table, { energy: 40 }, (game) => spendStop(stopped(game), table, 0).energy === 60);
    const fed = spendStop(stopped(caught), table, 0);
    expect(fed).toMatchObject({
      phase: 'stop',
      eaten: [1],
      met: [1],
      plate: [1],
      practice: { 1: 1 },
      day: 1,
      notice: 1,
    });
    expect(fed.result!.text).toBe('Pip fed on test fish in the Test Sea.');
    expect(spendStop(stopped({ ...caught, eaten: [1], met: [1] }), table, 0).eaten).toEqual([1]);
  });

  it('misses, and may starve of it', () => {
    const missed = firstRun(table, { energy: 2 }, (game) => spendStop(stopped(game), table, 0).energy === 0);
    const after = spendStop(stopped(missed), table, 0);
    expect(after.ending).toEqual({ kind: 'starved' });
    expect(after.result!.text).toContain('missed test fish');
  });

  it('finds something unnamed in a blank', () => {
    const blank = plainTable('tern', [], plainWorld({ effort: 0 }));
    const lucky = firstRun(blank, { energy: 40 }, (game) => spendStop(stopped(game, blank), blank, 0).energy > 40);
    const after = spendStop(stopped(lucky, blank), blank, 0);
    expect(after.result!.text).toContain('something nobody has named here');
    expect(after.eaten).toEqual([]);
  });

  it('rests, sometimes mending a wound', () => {
    const rest = (game: Game) => spendStop(stopped(game), table, 1);
    const mended = firstRun(table, { energy: 40, health: 2 }, (game) => rest(game).health === 3);
    expect(rest(mended).result!.text).toContain('a wound mended');
    const unmended = firstRun(table, { energy: 40, health: 2 }, (game) => rest(game).health === 2);
    expect(rest(unmended).energy).toBe(43);
  });

  it('ignores a choice that is not there', () => {
    const game = stopped(run(table));
    expect(spendStop(game, table, 9)).toBe(game);
    expect(spendStop(run(table), table, 0).phase).toBe('roam');
  });

  it('brings a hunter or a thief to a meal, and nobody to a thief’s miss', () => {
    const hunted = plainTable('tern', [fish, hunter]);
    const met = firstRun(hunted, {}, (game) => spendStop(stopped(game, hunted), hunted, 0).phase === 'event');
    expect(spendStop(stopped(met, hunted), hunted, 0)).toMatchObject({ met: expect.arrayContaining([2]) as number[] });
    const robbed = plainTable('tern', [fish, thief]);
    const quiet = firstRun(robbed, {}, (game) => {
      const after = spendStop(stopped(game, robbed), robbed, 0);
      return visitor(game, robbed.journey, robbed.wildlife) !== undefined && after.eaten.length === 0;
    });
    expect(spendStop(stopped(quiet, robbed), robbed, 0).phase).toBe('stop');
  });
});

describe('meetings', () => {
  const table = plainTable('tern', [fish, hunter, thief]);
  const caught = { kind: 'food', label: 'Test fish', note: '', chance: 1, energy: 20, risk: 0 } as const;

  it('reads names as they stand in a sentence', () => {
    expect(['Great skua', 'Arctic skua', 'Eurasian hobby', 'Orca'].map(withArticle)).toEqual([
      'a great skua',
      'an Arctic skua',
      'a Eurasian hobby',
      'an orca',
    ]);
    expect(sentenceName("Eleonora's falcon")).toBe("Eleonora's falcon");
  });

  it('lets it hide only among its own', () => {
    const labels = (isAmongKin: boolean) =>
      encounter(run(table), table.journey, hunter, null, isAmongKin)!.choices.map((choice) => choice.label);
    expect(labels(true)).toEqual(['Twist and climb', 'Vanish into the crowd']);
    expect(labels(false)).toEqual(['Twist and climb', 'Run for it now']);
  });

  it('gives quick wits better odds, and a thief half the catch', () => {
    const [plain, lucky] = (['wings', 'luck'] as const).map((gift) =>
      encounter(run(table, { gift }), table.journey, thief, caught, false)!,
    );
    expect(lucky!.choices[0]!.chance).toBeGreaterThan(plain!.choices[0]!.chance!);
    expect(plain!.choices[1]!.good.energy).toBe(-10);
    expect(encounter(run(table), table.journey, thief, null, false)).toBeNull();
  });

  it('kills by name', () => {
    const meeting = encounter(run(table), table.journey, hunter, null, false)!;
    const doomed = firstRun(
      table,
      { phase: 'event', happening: meeting, health: 1 },
      (game) => decide(game, table, 0).health === 0,
    );
    expect(decide(doomed, table, 0).ending).toEqual({ kind: 'hunted', by: 'a great skua' });
    const fled = decide(run(table, { phase: 'event', happening: meeting }), table, 1);
    expect(fled).toMatchObject({ phase: 'roam', energy: 66 });
  });
});

describe('happenings', () => {
  const table = plainTable('tern');

  it('goes on to the stop, remembering what happened', () => {
    const good = { text: '{name} made a friend.', mark: 'companion' } as const;
    const after = decide(run(table, settledBy({ label: 'Yes', hint: '', good })), table, 0);
    expect(after).toMatchObject({ phase: 'stop', marks: ['companion'], happening: null });
    expect(after.result).toMatchObject({ text: 'Pip made a friend.', tone: 'good' });
    expect(after.diary.at(-1)!.weight).toBe(3);
  });

  it('can kill, starve or use up the season', () => {
    const choose = (good: Choice['good'], changes: Partial<Game> = {}): Ending | null =>
      decide(run(table, { ...settledBy({ label: 'Yes', hint: '', good }, { cause: 'a storm' }), ...changes }), table, 0)
        .ending;
    expect(choose({ text: '', health: -1 }, { health: 1 })).toEqual({ kind: 'lost', to: 'a storm' });
    expect(choose({ text: '', energy: -90 })).toEqual({ kind: 'starved' });
    expect(choose({ text: '', days: 200 })).toEqual({ kind: 'late' });
  });

  it('ignores a choice that is not there', () => {
    const game = run(table);
    expect(decide(game, table, 0)).toBe(game);
  });

  const setting: Setting = {
    ...{ journey: table.journey, isAir: true, isSea: true, isLand: false, isCoast: false, isUncharted: true },
    ...{ hasKin: true, celsius: 15, wind: 12, lat: 20, lng: -50, month: 9 },
  };
  /** Every happening a setting can bring, over many seeds. */
  const seen = (changes: Partial<Setting>, used: string[] = []) =>
    new Set(
      Array.from(
        { length: 1500 },
        (_item, seed) => happeningFor(run(table, { seed, used }), { ...setting, ...changes })?.id,
      ),
    );

  it('fits the place, the season and the animal', () => {
    const atSea = seen({});
    for (const id of ['storm', 'blank', 'kin', 'youngster', 'ship', 'hurricane', 'doze']) expect(atSea).toContain(id);
    expect(atSea).toContain(undefined);
    expect(seen({ month: 12 })).not.toContain('hurricane');
    expect(seen({ celsius: -5 })).toContain('cold-hands');
    const land = { isSea: false, isLand: true, isCoast: false };
    expect(seen({ ...land, journey: journeyOf('swallow'), celsius: 35 })).toContain('oasis');
    const autumn = seen({ ...land, journey: journeyOf('monarch'), celsius: 9, lat: 35, lng: -97 });
    for (const id of ['garden', 'highway', 'frost', 'classroom']) expect(autumn).toContain(id);
    const water = { isAir: false, journey: journeyOf('leatherback') };
    for (const id of ['plastic', 'net', 'shipping-lane', 'bloom']) expect(seen(water)).toContain(id);
    expect(seen({ isAir: false, isCoast: true, journey: journeyOf('humpback') })).toContain('whale-watchers');
  });

  it('comes once a run, and not at all when nothing fits', () => {
    expect(seen({}, ['storm'])).not.toContain('storm');
    const nothing = {
      isSea: false,
      isUncharted: false,
      hasKin: false,
      wind: 0,
      month: 12,
      isLand: false,
      isCoast: false,
    };
    const quiet = seen({ ...nothing, journey: { ...table.journey, id: 'humpback' } }, ['net', 'shipping-lane', 'song']);
    expect([...quiet]).toEqual([undefined]);
  });

  it('describes where the traveller is', () => {
    const coast = plainTable('monarch', [], plainWorld({ land: 4, effort: 1 }));
    const found = settingOf(run(coast), coast.journey, coast.world, coast.wildlife);
    expect(found).toMatchObject({
      isAir: true,
      isCoast: true,
      isSea: false,
      isLand: false,
      isUncharted: true,
      month: 8,
    });
  });
});

describe('whole runs', () => {
  /** Plays to the end, always taking the same kind of choice. */
  function play(table: Table, seed: number, pick: (count: number) => number): Game {
    let game = newGame(table, seed, 'Pip', 'luck');
    for (let step = 0; step < 1000 && !game.ending; step++) {
      if (game.phase === 'roam') {
        const [first] = advise(game, table, tripsFrom(game, table.journey, table.world));
        game = travel(game, table, first!.cell);
      } else if (game.phase === 'event') game = decide(game, table, pick(game.happening!.choices.length));
      else if (game.phase === 'lesson') game = learn(game, table, pick(game.offers.length));
      else if (game.deeds > 1) game = setOff(game, table);
      else game = spendStop(game, table, pick(game.options.length));
    }
    return game;
  }

  it.each(JOURNEYS.map((journey) => journey.id))('always ends for the %s, the same way each time', (id) => {
    const table = realTable(id);
    for (const [seed, pick] of [
      [1, () => 0],
      [2, (count: number) => count - 1],
    ] as const) {
      const game = play(table, seed, pick);
      expect(game.ending).not.toBeNull();
      expect(game.energy).toBeGreaterThanOrEqual(0);
      expect(game.energy).toBeLessThanOrEqual(100);
      expect(play(table, seed, pick)).toEqual(game);
      expect(JSON.parse(JSON.stringify(game))).toEqual(game);
      expect(scoreOf(game, table.journey)).toBeGreaterThan(0);
    }
  });
});

describe('the end', () => {
  const table = plainTable(
    'tern',
    [1, 2, 3, 4].map((key) => everywhere({ key, english: `Fish ${key}` })),
  );
  const over = (ending: Ending, changes: Partial<Game> = {}) =>
    run(table, { phase: 'over', ending, day: 100, ...changes });

  it('scores getting there, in what state and with whom', () => {
    const game = over({ kind: 'arrived' }, { energy: 50, marks: ['companion', 'equator'], eaten: [1, 2] });
    expect(Object.fromEntries(scoreLines(game, table.journey).map(({ label, points }) => [label, points]))).toEqual({
      'Got there': 1000,
      'Days to spare': 200,
      'Energy left': 200,
      'Still in one piece': 180,
      'Brought the youngster': 200,
      'Kinds eaten': 60,
      'Ringed, charted or over the equator': 50,
    });
    expect(scoreLines(over({ kind: 'arrived' }), table.journey).map(({ label }) => label)).not.toContain('Kinds eaten');
  });

  it('scores how far it got otherwise', () => {
    const start = startCell(table.journey);
    expect(progress(table.journey, start, start)).toBe(0);
    expect(progress(table.journey, start, endCell(table.journey))).toBe(1);
    expect(scoreOf(over({ kind: 'late' }), table.journey)).toBe(0);
  });

  it('adds up distance and daylight', () => {
    const [from, to] = [247, grid()[247]!.neighbours[0]!];
    expect(kmTravelled([from, to, from])).toBeGreaterThan(580);
    const hours = daylightSeen(over({ kind: 'late' }, { path: [from, to, from], dates: [0, 5, 10] }), table.journey);
    expect(hours).toBeGreaterThan(140);
    expect(hours).toBeLessThan(180);
  });

  const endings: [Ending, string, string][] = [
    [{ kind: 'arrived' }, 'Pip made it in 100 days', 'Pip reached the Weddell Sea'],
    [{ kind: 'late' }, 'Pip ran out of season', 'the season was over'],
    [{ kind: 'starved' }, 'Pip ran out of energy', 'had nothing left'],
    [{ kind: 'hunted', by: 'a great skua' }, 'Pip was eaten by a great skua', 'got no further'],
    [{ kind: 'lost', to: 'a storm' }, 'Pip was finished off by a storm', 'got no further'],
  ];

  it.each(endings)('tells %j', (ending, title, last) => {
    expect(headline('Pip', ending, 100)).toBe(title);
    expect(tellStory(over(ending), table.journey, table.world, table.wildlife.species).at(-1)).toContain(last);
  });

  it('tells the moments that mattered, in order, and what it ate', () => {
    const entry = (text: string, weight: number, day: number) => ({
      text,
      weight,
      day,
      cell: 5,
      tone: 'plain' as const,
    });
    const first = run(table).diary[0]!;
    const diary = [first, ...[2, 0, 3, 2, 2, 2, 2, 2].map((weight, day) => entry(`Moment ${day}.`, weight, day))];
    const tell = (changes: Partial<Game>) =>
      tellStory(over({ kind: 'arrived' }, { diary, ...changes }), table.journey, table.world, table.wildlife.species);
    const story = tell({ eaten: [1, 2, 3, 4], marks: ['companion'] });
    expect(story[0]).toBe('On 1 August, Pip the Arctic tern left the Farne Islands.');
    expect(story.filter((line) => line.includes('Moment'))).toHaveLength(6);
    expect(story).not.toContainEqual(expect.stringContaining('Moment 1.'));
    expect(story).toContain('It lived on fish 1, fish 2 and fish 3, and 1 other thing.');
    expect(story.at(-1)).toContain('with a youngster close behind');
    expect(tell({ eaten: [1, 2, 3, 4, 4] })).toContainEqual(expect.stringContaining('and 2 other things.'));
    expect(tell({ eaten: [1] })).toContain('It lived on fish 1.');
  });
});
