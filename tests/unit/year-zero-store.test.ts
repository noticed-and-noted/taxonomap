/** Year Zero's progress and streak, remembered in the browser. */
import { $yearZero, currentStreak, openGame, playRound, takeClue } from '~/stores/year-zero';
import { memoryStorage } from './helpers/storage';

/** Plays a whole day, `yearsOut` years out each round. */
function playDay(game: number, yearsOut = 0) {
  openGame(game);
  for (let round = 0; round < 3; round++) playRound(2000 + yearsOut, 2000);
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('Year Zero progress', () => {
  it('carries on with today’s game after a reload, clue and all', () => {
    openGame(5);
    playRound(1990, 1995);
    takeClue();
    openGame(5);
    expect($yearZero.get()).toMatchObject({ game: 5, hasClue: true });
    playRound(1991, 1991);
    openGame(5);
    expect($yearZero.get()).toMatchObject({
      hasClue: false,
      rounds: [
        { guess: 1990, stopYear: 1995, usedClue: false },
        { guess: 1991, stopYear: 1991, usedClue: true },
      ],
    });
  });

  it('starts a new day with no rounds, keeping the best day', () => {
    playDay(5, 1);
    openGame(6);
    expect($yearZero.get()).toMatchObject({ game: 6, rounds: [], gamesFinished: 1, bestPoints: 288 });
    playDay(6, 5);
    expect($yearZero.get()).toMatchObject({ gamesFinished: 2, bestPoints: 288 });
  });

  it('keeps a streak over one missed day, but not two', () => {
    openGame(1);
    expect(currentStreak($yearZero.get())).toBe(0);
    playDay(1);
    playDay(2);
    playDay(4);
    expect(currentStreak($yearZero.get())).toBe(3);
    openGame(7);
    expect(currentStreak($yearZero.get())).toBe(0);
    playDay(7);
    expect(currentStreak($yearZero.get())).toBe(1);
  });

  it('starts afresh from storage that is corrupt, or holds nonsense', () => {
    localStorage.setItem('year-zero', '{oops');
    openGame(3);
    expect($yearZero.get()).toMatchObject({ game: 3, rounds: [], streak: 0 });
    localStorage.setItem('year-zero', JSON.stringify({ game: 3, streak: 'lots', rounds: [null, { guess: 1 }] }));
    openGame(3);
    expect($yearZero.get()).toMatchObject({ game: 3, rounds: [], streak: 0 });
    localStorage.setItem('year-zero', 'null');
    openGame(3);
    expect($yearZero.get()).toMatchObject({ game: 3, rounds: [] });
  });

  it('still plays with storage blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    playDay(2);
    expect($yearZero.get().rounds).toHaveLength(3);
  });
});
