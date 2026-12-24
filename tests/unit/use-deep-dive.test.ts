// @vitest-environment jsdom
/** Playing a dive: loading, answering, running out of time, and picking up where a reload left off. */
import { createApp, nextTick, type App } from 'vue';
import type { AnswerFile } from '~/lib/deep-record/answers';
import { memoryStorage } from './helpers/storage';

const FILE: AnswerFile = {
  counted: '2026-12-24',
  answers: [
    [1, 'Red Fox', 'Vulpes vulpes', 1000],
    [2, 'Arctic Fox', 'Vulpes lagopus', 20],
  ],
};

let app: App | undefined;

/** Mounts a fresh copy of the game, as a page load does. */
async function play() {
  app?.unmount();
  vi.resetModules();
  const { useDeepDive } = await import('~/composables/useDeepDive');
  const stores = await import('~/stores/deep-record');
  let game!: ReturnType<typeof useDeepDive>;
  app = createApp({
    setup() {
      game = useDeepDive();
      return () => null;
    },
  });
  app.mount(document.createElement('div'));
  await nextTick();
  return { game, stores };
}

type Game = Awaited<ReturnType<typeof play>>['game'];

async function answer(game: Game, text: string) {
  await game.goOn();
  game.draft.value = text;
  return game.submit();
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 12) });
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('fetch', async () => Response.json(FILE));
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useDeepDive', () => {
  it('takes the first answer that fits, and keeps asking until then', async () => {
    const { game } = await play();
    expect(game.phase.value).toBe('intro');
    expect((await answer(game, 'unicorn')).kind).toBe('unknown');
    expect(game.phase.value).toBe('question');
    game.draft.value = 'arctic fox';
    game.submit();
    expect(game.phase.value).toBe('reveal');
    expect(game.index.value).toBe(0);
    expect(game.dive.value.results).toMatchObject([{ depth: 2187, answer: { key: 2, records: 20 } }]);
  });

  it('takes what is typed when time runs out, or counts a miss', async () => {
    const { game } = await play();
    await game.goOn();
    game.draft.value = 'red fox';
    vi.advanceTimersByTime(29_000);
    expect(game.secondsLeft.value).toBeCloseTo(1);
    expect(game.phase.value).toBe('question');
    vi.advanceTimersByTime(1_000);
    expect(game.phase.value).toBe('reveal');
    await game.goOn();
    vi.advanceTimersByTime(30_000);
    expect(game.dive.value.results.map(({ answer: given }) => given?.key)).toEqual([1, undefined]);
  });

  it('has no clock when the player turns it off, and remembers that', async () => {
    const { stores } = await play();
    stores.setUntimed(true);
    const { game } = await play();
    await game.goOn();
    vi.advanceTimersByTime(120_000);
    expect(game.phase.value).toBe('question');
    expect(game.dive.value.isUntimed).toBe(true);
  });

  it('carries on after a reload, then ends with a streak', async () => {
    const first = await play();
    await answer(first.game, 'red fox');
    const { game, stores } = await play();
    expect(game.phase.value).toBe('intro');
    expect(game.index.value).toBe(1);
    for (let question = 1; question < game.questions.length; question++) await answer(game, 'red fox');
    expect(stores.$diveHistory.get()).toEqual({ lastDive: 3, streak: 1, deepest: 187 * 5 });
    await game.goOn();
    expect(game.phase.value).toBe('finished');
    expect((await play()).game.phase.value).toBe('finished');
  });

  it('starts afresh the next day, or when the saved dive had other questions', async () => {
    const { game, stores } = await play();
    await answer(game, 'red fox');
    localStorage.setItem(stores.DIVE_KEY, JSON.stringify({ ...game.dive.value, results: [{ questionId: 'gone' }] }));
    expect((await play()).game.index.value).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 27, 12));
    expect((await play()).game.dive.value).toMatchObject({ number: 4, results: [] });
  });

  it('says when a question can’t load, and drops one overtaken by another try', async () => {
    const { game } = await play();
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    await game.goOn();
    expect(game.error.value).not.toBeNull();
    expect(game.phase.value).toBe('intro');
    vi.stubGlobal('fetch', async () => Response.json(FILE));
    const overtaken = game.goOn();
    await Promise.all([overtaken, game.goOn()]);
    expect(game.phase.value).toBe('question');
  });

  it('plays on without storage', async () => {
    vi.stubGlobal('localStorage', undefined);
    const { game } = await play();
    await answer(game, 'red fox');
    expect(game.dive.value.results).toHaveLength(1);
  });
});
