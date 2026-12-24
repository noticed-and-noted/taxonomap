/** useNameGame and useCountdown: a game from the way in to the result, with the clock faked. */
import { effectScope, type EffectScope } from 'vue';

import type { UsableImage } from '~/lib/gbif';
import { DAILY_NAMES, dailyCards, type NameCard } from '~/lib/real-or-ridiculous/game';
import { useNameGame } from '~/composables/useNameGame';
import { memoryStorage } from './helpers/storage';

const namePhotos = vi.fn(async (cards: readonly NameCard[], _signal: AbortSignal) => {
  const photo: UsableImage = { source: 'inat', photoId: 1, url: 'https://photos.test/1/square.jpg', licence: 'CC0' };
  return new Map(cards.filter(({ isReal }) => isReal).map(({ name }) => [name, photo]));
});
vi.mock('~/lib/real-or-ridiculous/photos', () => ({
  PHOTO_BATCH: 10,
  namePhotos: (...args: Parameters<typeof namePhotos>) => namePhotos(...args),
}));

let scope: EffectScope;
let isTimed: boolean;
const setUp = () => scope.run(() => useNameGame(() => isTimed))!;
type Game = ReturnType<typeof setUp>;

const answerWell = (game: Game) => game.answer(game.card.value!.isReal);
const answerBadly = (game: Game) => game.answer(!game.card.value!.isReal);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 25, 12) });
  vi.stubGlobal('localStorage', memoryStorage());
  namePhotos.mockClear();
  scope = effectScope();
  isTimed = true;
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("today's ten", () => {
  it('runs from the way in to a result that stays for the day', async () => {
    const game = setUp();
    expect(game.phase.value).toBe('intro');
    game.play('daily');
    expect(game.card.value).toEqual(dailyCards(2)[0]);
    await vi.advanceTimersByTimeAsync(0);
    expect(game.photos.value.size).toBe(dailyCards(2).filter(({ isReal }) => isReal).length);

    for (let index = 0; index < DAILY_NAMES; index++) {
      expect(game.phase.value).toBe('question');
      if (index) answerWell(game);
      else answerBadly(game);
      expect(game.phase.value).toBe('reveal');
      expect(game.card.value).toEqual(dailyCards(2)[index]);
      expect(game.isOver.value).toBe(index === DAILY_NAMES - 1);
      game.goOn();
    }
    expect(game.phase.value).toBe('result');
    expect(game.outcomes.value.filter((outcome) => outcome === 'right')).toHaveLength(DAILY_NAMES - 1);
    expect(game.progress.value.streak).toBe(1);
    expect(namePhotos).toHaveBeenCalledOnce();

    const nextVisit = setUp();
    nextVisit.play('daily');
    expect(nextVisit.phase.value).toBe('result');
  });

  it('picks up where it was left', () => {
    const game = setUp();
    game.play('daily');
    answerWell(game);
    const nextVisit = setUp();
    nextVisit.play('daily');
    expect(nextVisit.card.value).toEqual(dailyCards(2)[1]);
  });
});

describe('the clock', () => {
  it('counts down, and answers for a player who runs out of time', () => {
    const game = setUp();
    game.play('daily');
    expect(game.secondsLeft.value).toBe(7);
    vi.advanceTimersByTime(2000);
    expect(game.secondsLeft.value).toBe(5);
    vi.advanceTimersByTime(5000);
    expect(game.outcomes.value).toEqual(['late']);
    expect(game.phase.value).toBe('reveal');
    expect(game.secondsLeft.value).toBeNull();
    // Too late to answer now.
    answerWell(game);
    expect(game.outcomes.value).toEqual(['late']);
  });

  it('can be turned off', () => {
    isTimed = false;
    const game = setUp();
    game.play('daily');
    vi.advanceTimersByTime(60_000);
    expect(game.secondsLeft.value).toBeNull();
    expect(game.phase.value).toBe('question');
  });
});

describe('Sudden death', () => {
  it('ends at the first mistake, keeping the best run', () => {
    const game = setUp();
    game.play('sudden-death');
    for (let index = 0; index < 11; index++) {
      answerWell(game);
      expect(game.isOver.value).toBe(false);
      game.goOn();
    }
    expect(namePhotos).toHaveBeenCalledTimes(2);
    answerBadly(game);
    expect(game.isOver.value).toBe(true);
    game.goOn();
    expect(game.phase.value).toBe('result');
    expect(game.bestBefore.value).toBe(0);
    expect(game.progress.value.best).toBe(11);

    game.play('sudden-death');
    expect(game.outcomes.value).toEqual([]);
    expect(game.bestBefore.value).toBe(11);
  });
});
