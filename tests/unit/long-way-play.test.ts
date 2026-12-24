// @vitest-environment jsdom
/** The Long Way's links, what the browser remembers, and the state behind the page. */
import { todaysSeed, useLongWay } from '~/composables/useLongWay';
import { raceHash, readRace, tidyName } from '~/lib/long-way/link';
import type { Ending, Game } from '~/lib/long-way/types';
import { $journal, loadJournal, pageOf, recordRun, savedRun, saveRun } from '~/stores/long-way';
import { baked, plainTable, run } from './helpers/long-way';

const table = plainTable('tern');
const finished = (ending: Ending, changes: Partial<Game> = {}) =>
  run(table, { phase: 'over', ending, day: 60, path: [247, 200, 5761], ...changes });
/** A link's hash holding anything at all. */
const holding = (value: unknown) => `#race=${btoa(JSON.stringify(value))}`;

beforeEach(() => {
  localStorage.clear();
  $journal.set({});
});
afterEach(() => vi.unstubAllGlobals());

describe('race links', () => {
  const endings: Ending[] = [
    { kind: 'arrived' },
    { kind: 'late' },
    { kind: 'hunted', by: "an Eleonora's falcon" },
    { kind: 'lost', to: 'a storm' },
  ];

  it.each(endings)('carries a run that ended %j', (ending) => {
    expect(readRace(`#${raceHash(finished(ending, { name: 'Señor Tërn' }), 900)}`)).toEqual({
      ...{ journey: 'tern', seed: 7, name: 'Señor Tërn', ending, days: 60, score: 900 },
      path: [247, 200, 5761],
    });
  });

  it('reads nothing from other addresses or damaged links', () => {
    for (const hash of ['', '#about', '#race=%%%', '#race=e30', holding([99])]) expect(readRace(hash)).toBeNull();
  });

  it('checks every part', () => {
    const good = [2, 'tern', 7, 'Pip', 0, '', 60, 900, '6v.5k'];
    expect(readRace(holding(good))).not.toBeNull();
    const bad: [number, unknown][] = [
      ...([
        [1, 'dodo'],
        [2, -1],
        [3, 5],
        [4, 9],
        [4, 'x'],
        [5, 5],
      ] as [number, unknown][]),
      ...([
        [6, 1.5],
        [7, 1e9],
        [8, 'zzzz'],
        [8, 5],
        [8, ''],
      ] as [number, unknown][]),
      [8, Array<string>(300).fill('1').join('.')],
    ];
    for (const [place, value] of bad) expect(readRace(holding(good.with(place, value as string)))).toBeNull();
  });

  it('cleans names and causes', () => {
    expect(tidyName('  <b>Pip\u0000   the  Extraordinarily Long')).toBe('bPip the Extraor');
    const race = (kind: number, cause: string) => readRace(holding([2, 'tern', 7, '<>', kind, cause, 60, 900, '6v']))!;
    expect(race(3, '<img>')).toMatchObject({ name: 'Somebody', ending: { by: 'img' } });
    expect(race(3, '!').ending).toEqual({ kind: 'hunted', by: 'something' });
    expect(race(4, '!').ending).toEqual({ kind: 'lost', to: 'the weather' });
  });
});

describe('what the browser remembers', () => {
  it('writes finished runs in the journal, best score and all', () => {
    recordRun(finished({ kind: 'arrived' }, { met: [1, 2] }), 900);
    recordRun(finished({ kind: 'late' }, { met: [2, 3] }), 400);
    $journal.set({});
    loadJournal();
    expect(pageOf($journal.get(), 'tern')).toEqual({ runs: 2, arrivals: 1, best: 900, met: [1, 2, 3] });
    expect(pageOf($journal.get(), 'monarch').runs).toBe(0);
  });

  it('starts blank when nothing, or nothing sensible, is saved', () => {
    loadJournal();
    expect($journal.get()).toEqual({});
    localStorage.setItem('long-way-journal', '{');
    loadJournal();
    expect($journal.get()).toEqual({});
  });

  it('keeps a run in progress until it is over or no longer fits', () => {
    const game = run(table);
    saveRun(game);
    expect(savedRun()).toEqual(game);
    saveRun({ ...game, journey: 'dodo' as never });
    expect(savedRun()).toBeNull();
    localStorage.setItem('long-way-run', JSON.stringify({ version: 0, game }));
    expect(savedRun()).toBeNull();
    saveRun(null);
    expect(localStorage.getItem('long-way-run')).toBeNull();
  });

  it('plays on when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => saveRun(run(table))).not.toThrow();
  });
});

describe('a game on the page', () => {
  const answer = (url: string) => ({
    ok: true,
    json: () => JSON.parse(baked(url.slice('/data/long-way/'.length, -'.json'.length))) as unknown,
  });

  it('gives everyone the same weather on a day', () => {
    expect(todaysSeed(new Date(2026, 11, 24, 1))).toBe(todaysSeed(new Date(2026, 11, 24, 23)));
    expect(todaysSeed(new Date(2026, 11, 25))).not.toBe(todaysSeed(new Date(2026, 11, 24)));
    expect(todaysSeed()).toBeGreaterThan(0);
  });

  it('offers to try again when the world does not load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const play = useLongWay();
    await play.open('');
    expect(play.hasFailed.value).toBe(true);
    // Nothing on the table yet: choices do nothing.
    play.go(5);
    expect(play.game.value).toBeNull();
    expect(play.advice.value).toEqual([]);
    expect(play.trips.value.size).toBe(0);
    // A failure for a journey no longer wanted says nothing about the one that is.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('godwit') ? { ok: false, status: 503 } : answer(url))),
    );
    await Promise.all([play.pickJourney('godwit'), play.pickJourney('monarch')]);
    expect(play.hasFailed.value).toBe(false);
    expect(play.table.value!.journey.id).toBe('monarch');
  });

  it('plays from setting off to the journal, saving as it goes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => answer(url)),
    );
    const play = useLongWay();
    await play.open('');
    expect(play.journeyId.value).toBe('tern');
    play.begin('  ', 'wings', 7);
    expect(play.game.value!.name).toBe('Pip');
    expect(play.look(0)).toBeNull();
    expect(play.trip.value).toBeUndefined();
    play.go(0);
    expect(play.game.value!).toMatchObject({ turn: 0, phase: 'stop' });
    play.leaveStop();

    const { cell } = play.advice.value[0]!;
    play.look(cell);
    expect(play.trip.value!.cell).toBe(cell);
    play.go(cell);
    expect(play.selected.value).toBeNull();
    expect(play.advice.value).toEqual([]);
    expect(play.trips.value.size).toBe(0);

    play.leave();
    expect(play.game.value).toBeNull();
    expect(play.unfinished.value!.turn).toBe(1);
    await play.resume();
    for (let step = 0; step < 500 && play.game.value!.phase !== 'over'; step++) {
      if (play.game.value!.phase === 'roam') play.go(play.advice.value[0]!.cell);
      play.learn(0);
      play.decide(0);
      play.spend(0);
      play.leaveStop();
    }
    expect(play.game.value!.phase).toBe('over');
    expect(pageOf($journal.get(), 'tern').runs).toBe(1);
    expect(savedRun()).toBeNull();
  });

  it('opens on the run a link carries, or the one left unfinished', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => answer(url)),
    );
    const race = `#${raceHash(finished({ kind: 'late' }, { journey: 'monarch' }), 10)}`;
    const raced = useLongWay();
    await raced.open(race);
    expect(raced.ghost.value!.journey).toBe('monarch');
    expect(raced.table.value!.journey.id).toBe('monarch');

    saveRun(run(plainTable('godwit')));
    const resumed = useLongWay();
    await resumed.open('');
    expect(resumed.table.value!.journey.id).toBe('godwit');
  });

  it('stays put when an unfinished run cannot be loaded', async () => {
    const play = useLongWay();
    saveRun(run(plainTable('swallow')));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await play.open('');
    await play.resume();
    expect(play.game.value).toBeNull();
  });

  it('keeps the last journey picked when an earlier one loads late', async () => {
    let finish = () => {};
    const held = new Promise<void>((resolve) => (finish = resolve));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('leatherback')) await held;
        return answer(url);
      }),
    );
    const play = useLongWay();
    const slow = play.pickJourney('leatherback');
    await play.pickJourney('tern');
    finish();
    await slow;
    expect(play.table.value!.journey.id).toBe('tern');
  });
});
