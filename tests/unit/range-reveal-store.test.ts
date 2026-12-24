// @vitest-environment jsdom
/** Range Reveal's saved games: turns, the puzzle showing, the streak and the player's figures. */
import { CORRECT, SKIPPED_TURN, type Guess } from '~/lib/range-reveal/guess';
import { memoryStorage } from './helpers/storage';

const RIGHT: Guess = { ...SKIPPED_TURN, key: 1, closeness: CORRECT };

/** The store as a page loads it on a December day, at an address. */
async function store(day: number, search = '') {
  vi.setSystemTime(new Date(2026, 11, day, 12));
  history.replaceState(null, '', `/play/range-reveal/${search}`);
  vi.resetModules();
  return import('~/stores/range-reveal');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', memoryStorage());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the puzzle showing', () => {
  it('is today’s, or the one the link names, but never one to come', async () => {
    expect((await store(24)).$puzzleNumber.get()).toBe(24);
    expect((await store(24, '?puzzle=3')).$puzzleNumber.get()).toBe(3);
    expect((await store(24, '?puzzle=99')).$puzzleNumber.get()).toBe(24);
    expect((await store(24, '?puzzle=-2')).$puzzleNumber.get()).toBe(1);
  });

  it('goes in the URL unless it is today’s', async () => {
    const { showPuzzle } = await store(24);
    showPuzzle(23);
    vi.runAllTimers();
    expect(location.search).toBe('?puzzle=23');
    showPuzzle(24);
    vi.runAllTimers();
    expect(location.search).toBe('');
  });

  it('moves on after midnight once refreshed', async () => {
    const { $puzzleNumber, refreshToday } = await store(24);
    vi.setSystemTime(new Date(2026, 11, 25, 8));
    refreshToday();
    expect($puzzleNumber.get()).toBe(25);
  });
});

describe('games', () => {
  it('are kept between visits, counting only the day’s own puzzle for the streak', async () => {
    const { takeTurn } = await store(24);
    takeTurn(24, SKIPPED_TURN);
    takeTurn(24, RIGHT);
    takeTurn(3, RIGHT);
    takeTurn(4, SKIPPED_TURN);
    const { $games, $playerStats } = await store(24);
    expect($games.get()).toEqual({
      turns: { 24: [SKIPPED_TURN, RIGHT], 3: [RIGHT], 4: [SKIPPED_TURN] },
      finishedOnDay: [24],
    });
    expect($playerStats.get()).toEqual({ finished: 2, solved: 2, streak: 1 });
  });

  it('last for the page when storage is blocked, and start afresh from a corrupt save', async () => {
    localStorage.setItem('range-reveal', '{');
    expect((await store(24)).$games.get().turns).toEqual({});
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const { $games, takeTurn } = await store(24);
    takeTurn(24, RIGHT);
    expect($games.get().turns[24]).toEqual([RIGHT]);
  });
});

describe('the streak', () => {
  it('forgives one missed day at a time, but not two', async () => {
    const { streakOf } = await store(24);
    expect(streakOf([], 24)).toBe(0);
    expect(streakOf([22, 23, 24], 24)).toBe(3);
    expect(streakOf([20, 22, 23], 24)).toBe(3);
    expect(streakOf([19, 22, 23], 24)).toBe(2);
    expect(streakOf([20, 21], 24)).toBe(0);
  });
});
