// @vitest-environment jsdom
/** Patient Zero's links, what the browser remembers, the real invasion beside a game, and the state behind the page. */
import { todaysSeed, usePatientZero } from '~/composables/usePatientZero';
import { challengeHash, readChallenge, tidyName } from '~/lib/patient-zero/link';
import { checkCountries, overlap } from '~/lib/patient-zero/reality';
import type { Game } from '~/lib/patient-zero/types';
import { $bests, loadBests, recordGame, savedGame, saveGame } from '~/stores/patient-zero';
import { bakedWorld, gameOn, placesIn, tableOf, WORLD } from './helpers/patient-zero';

const table = tableOf('rat');
const reaching = (...countries: string[]) => WORLD.places.map(({ country }) => (countries.includes(country) ? 2 : -1));
const finished = (changes: Partial<Game> = {}) =>
  gameOn(table, { turn: 42, ending: 'time', shares: [0.1, 0.321], since: reaching('CN', 'FR'), ...changes });
/** A link's hash holding anything at all. */
const holding = (value: unknown) => `#beat=${btoa(JSON.stringify(value))}.AAAA`;

beforeEach(() => {
  localStorage.clear();
  $bests.set({});
});
afterEach(() => vi.unstubAllGlobals());

describe('challenge links', () => {
  it('carry a finished game', () => {
    const rival = readChallenge(`#${challengeHash(finished({ name: 'Señor Rät' }), table)}`, WORLD)!;
    expect(rival).toMatchObject({
      ...{ invader: 'rat', start: 'shanghai', seed: 7, name: 'Señor Rät', share: 0.321, turn: 42 },
      boast: 'reached 2 countries',
    });
    expect([...rival.reached].toSorted((left, right) => left - right)).toEqual(
      [...placesIn('CN'), ...placesIn('FR')].toSorted((left, right) => left - right),
    );
  });

  it('are ignored when damaged, or not links at all', () => {
    for (const hash of ['', '#about', '#beat=%%%', '#beat=e30', holding([99])]) {
      expect(readChallenge(hash, WORLD)).toBeNull();
    }
  });

  it('are checked in every part', () => {
    const good = [1, 'rat', 'shanghai', 7, 'Pip', 'won', 500, 42];
    expect(readChallenge(holding(good), WORLD)).toMatchObject({ name: 'Pip', share: 0.5 });
    expect(readChallenge(holding(good.with(4, ' <> ')), WORLD)!.name).toBe('Somebody');
    const bad: [number, unknown][] = [
      ...([
        [1, 'dodo'],
        [2, 'atlantis'],
        [3, -1],
        [4, 5],
      ] as [number, unknown][]),
      ...([
        [5, null],
        [6, 1001],
        [7, 1.5],
      ] as [number, unknown][]),
    ];
    for (const [part, value] of bad) expect(readChallenge(holding(good.with(part, value as string)), WORLD)).toBeNull();
  });

  it('trim names to something short and harmless', () => {
    expect(tidyName('  <b>Gary\u0000 the   Great and Terrible')).toBe('bGary the Great');
  });
});

describe('what the browser remembers', () => {
  it('keeps the best share for each species', () => {
    recordGame(finished());
    recordGame(finished({ shares: [0.2] }));
    $bests.set({});
    loadBests();
    expect($bests.get()).toEqual({ rat: 0.321 });
  });

  it('keeps the game in progress until it is over, and drops one it cannot read', () => {
    const game = gameOn(table);
    saveGame(game);
    expect(savedGame()).toEqual(game);
    saveGame(null);
    expect(savedGame()).toBeNull();
    saveGame({ ...game, invader: 'dodo' as 'rat' });
    expect(savedGame()).toBeNull();
    for (const text of ['{', '{"version":0}', '{"version":1}']) {
      localStorage.setItem('patient-zero-game', text);
      expect(savedGame()).toBeNull();
    }
  });

  it('plays on where storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => saveGame(gameOn(table))).not.toThrow();
    expect(() => loadBests()).not.toThrow();
  });
});

describe('the real invasion', () => {
  const game = finished({ since: reaching('CN', 'FR', 'KG') });

  it('is compared place by place', () => {
    const { both, onlyYours, onlyReal } = overlap(game, table);
    const recorded = WORLD.records.rat.filter((turn) => turn >= 0).length;
    expect(both + onlyReal).toBe(recorded);
    expect(both + onlyYours).toBe(game.since.filter((turn) => turn >= 0).length);
  });

  it('is compared country by country, on the board only', () => {
    const check = checkCountries(game, table, { introduced: ['FR', 'US', 'XX'], invasive: ['US'] });
    expect(check).toMatchObject({ introduced: 2, matched: 1, invasive: 1 });
    const recorded = WORLD.places.some(({ country }, index) => country === 'KG' && WORLD.records.rat[index]! >= 0);
    expect(check.firsts.includes('Kyrgyzstan')).toBe(!recorded);
  });
});

describe('playing', () => {
  const loads = () =>
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve(bakedWorld()) }));

  it('has the same luck all day, and other luck tomorrow', () => {
    expect(todaysSeed(new Date(2026, 5, 15, 8))).toBe(todaysSeed(new Date(2026, 5, 15, 20)));
    expect(todaysSeed(new Date(2026, 5, 15))).not.toBe(todaysSeed(new Date(2026, 5, 16)));
    expect(todaysSeed()).toBeGreaterThanOrEqual(0);
  });

  it('says when the world did not load, and plays once it does', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    const play = usePatientZero();
    await play.open('');
    expect(play.hasFailed.value).toBe(true);
    expect(play.table.value).toBeNull();
    expect(play.ships.value).toEqual([]);
    loads();
    await play.open('');
    expect(play.hasFailed.value).toBe(false);

    play.start('shanghai', ' ', 7);
    expect(play.game.value!.name).toBe('Gary');
    const [first, second] = play.ships.value;
    play.board(first!.id);
    play.board(second!.id);
    expect(play.aboard.value).toEqual([second!.id]);
    play.board(second!.id);
    expect(play.aboard.value).toEqual([]);
    play.game.value = { ...play.game.value!, points: 60, event: 'storm' };
    play.choose(1);
    play.evolve('litters');
    play.perform('swarm');
    expect(play.game.value).toMatchObject({ traits: ['litters'], isSwarming: true });
    play.endTurn();
    expect(play.before.value!.turn).toBe(0);
    expect(savedGame()!.turn).toBe(1);

    play.leave();
    expect(play.game.value).toBeNull();
    expect(play.unfinished.value!.turn).toBe(1);
    play.resume();
    expect(play.game.value!.turn).toBe(1);
    play.game.value = { ...play.game.value!, turn: 41, event: null };
    play.endTurn();
    expect(play.game.value.ending).toBe('time');
    expect(savedGame()).toBeNull();
    expect($bests.get().rat).toBeGreaterThan(0);
  });

  it('takes up a challenge before an unfinished game', async () => {
    loads();
    saveGame(gameOn(tableOf('toad')));
    const play = usePatientZero();
    await play.open('');
    expect(play.invaderId.value).toBe('toad');
    await play.open(`#${challengeHash(finished(), table)}`);
    expect(play.invaderId.value).toBe('rat');
    expect(play.rival.value!.name).toBe('Gary');
  });
});
