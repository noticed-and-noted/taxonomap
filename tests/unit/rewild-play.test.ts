// @vitest-environment jsdom
/** Rewild's saved runs and best scores, and the state behind the page: starting, resuming, visiting and failing to load. */
import { todaysSeed, useRewild } from '~/composables/useRewild';
import { choose, isOver, LAST_YEAR, release, wait } from '~/lib/rewild/game';
import { visitHash, type SavedRun } from '~/lib/rewild/link';
import { $bestScores, loadBestScores, recordScore, savedRun, saveRun } from '~/stores/rewild';
import { memoryStorage } from './helpers/storage';
import { baked, playToTheEnd, realTable } from './helpers/rewild';

const SEED = 7;
const run: SavedRun = { valley: 'glen', seed: SEED, name: 'Ada', moves: 'a.' };
const finished = (): SavedRun => ({ ...run, moves: playToTheEnd(realTable('glen'), SEED).moves });

/** Answers for the baked files; add a valley to `broken` to make its load fail. */
const broken = new Set<string>();

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  $bestScores.set({});
  broken.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const id = /(\w+)\.json$/.exec(url)![1] as SavedRun['valley'];
      return Promise.resolve(new Response(broken.has(id) ? '' : baked(id), { status: broken.has(id) ? 503 : 200 }));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('what the browser remembers', () => {
  it('keeps the run in progress until it is let go', () => {
    expect(savedRun()).toBeNull();
    saveRun(run);
    expect(savedRun()).toEqual(run);
    saveRun(null);
    expect(savedRun()).toBeNull();
  });

  it('ignores a run played by other rules, or damaged', () => {
    localStorage.setItem('rewild-run', JSON.stringify({ ...run, version: 0 }));
    expect(savedRun()).toBeNull();
    localStorage.setItem('rewild-run', '{');
    expect(savedRun()).toBeNull();
  });

  it('keeps only a better score', () => {
    recordScore('glen', 900);
    recordScore('glen', 400);
    recordScore('coa', 100);
    $bestScores.set({});
    loadBestScores();
    expect($bestScores.get()).toEqual({ glen: 900, coa: 100 });
  });

  it('plays on with storage blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    loadBestScores();
    recordScore('glen', 5);
    expect($bestScores.get()).toEqual({ glen: 5 });
  });
});

describe('the page', () => {
  it('starts in the first valley, and saves each move', async () => {
    const rewild = useRewild();
    await rewild.open('');
    expect(rewild.valleyId.value).toBe('lamar');
    rewild.start(' ', SEED);
    expect(rewild.game.value).toMatchObject({ name: 'Somebody', year: 0 });
    expect(rewild.make(release(0))).toBe(true);
    expect(rewild.make('?')).toBe(false);
    expect(savedRun()).toMatchObject({ valley: 'lamar', moves: 'a' });
    rewild.leave();
    expect(rewild.game.value).toBeNull();
    expect(rewild.unfinished.value).toMatchObject({ moves: 'a' });
  });

  it('does nothing with a move when nothing is being played', () => {
    expect(useRewild().make(wait())).toBe(false);
  });

  it('lets up to five years pass, stopping when something happens', async () => {
    const rewild = useRewild();
    await rewild.open('');
    rewild.start('Ada', SEED);
    rewild.letRun();
    expect(rewild.game.value!.year).toBeGreaterThan(0);
    expect(rewild.game.value!.year).toBeLessThanOrEqual(5);
    while (!isOver(rewild.game.value!)) {
      const before = rewild.game.value!.year;
      if (rewild.game.value!.choice) rewild.make(choose(1));
      else rewild.letRun();
      expect(rewild.game.value!.year - before).toBeLessThanOrEqual(5);
    }
    expect(rewild.game.value!.year).toBe(LAST_YEAR);
    rewild.letRun();
    expect(rewild.game.value!.year).toBe(LAST_YEAR);
  });

  it('scores a finished run and forgets it as one to resume', async () => {
    const rewild = useRewild();
    const { moves } = finished();
    saveRun({ ...run, moves: moves.slice(0, -1) });
    await rewild.open('');
    expect(rewild.valleyId.value).toBe('glen');
    await rewild.resume();
    expect(rewild.legacy.value).toBeNull();
    rewild.selected.value = 2;
    rewild.make(moves.at(-1)!);
    expect(rewild.legacy.value!.score).toBe($bestScores.get().glen);
    expect(rewild.selected.value).toBeNull();
    expect(savedRun()).toBeNull();
  });

  it('drops a saved run that cannot have been played', async () => {
    saveRun({ ...run, moves: 'zzzz' });
    const rewild = useRewild();
    await rewild.open('');
    await rewild.resume();
    expect(rewild.game.value).toBeNull();
    expect(rewild.unfinished.value).toBeNull();
  });
});

describe('visiting', () => {
  it('shows a friend’s finished valley', async () => {
    const rewild = useRewild();
    await rewild.open(`#${visitHash(finished())}`);
    expect(rewild.isVisit.value).toBe(true);
    expect(rewild.game.value).toMatchObject({ name: 'Ada', year: LAST_YEAR });
    expect(rewild.isLinkBroken.value).toBe(false);
  });

  it('says so when a link leads nowhere', async () => {
    const rewild = useRewild();
    for (const hash of ['#nonsense', `#${visitHash(run)}`, `#${visitHash({ ...run, moves: 'zzzz' })}`]) {
      await rewild.open(hash);
      expect(rewild.isLinkBroken.value).toBe(true);
      expect(rewild.game.value).toBeNull();
    }
  });
});

describe('a valley that does not load', () => {
  it('can be tried again, and keeps the run waiting for it', async () => {
    broken.add('gorongosa');
    saveRun({ ...run, valley: 'gorongosa', moves: '.' });
    const rewild = useRewild();
    await rewild.open('');
    expect(rewild.hasFailed.value).toBe(true);
    await rewild.resume();
    expect(rewild.unfinished.value).not.toBeNull();
    broken.clear();
    await rewild.pickValley('gorongosa');
    expect(rewild.hasFailed.value).toBe(false);
    expect(rewild.table.value).not.toBeNull();
  });

  it('never takes the place of a later pick', async () => {
    broken.add('coa');
    const rewild = useRewild();
    const slow = rewild.pickValley('coa');
    await rewild.pickValley('lamar');
    await slow;
    expect(rewild.hasFailed.value).toBe(false);
    expect(rewild.table.value!.valley.id).toBe('lamar');
  });

  it('nor does one that loads late', async () => {
    broken.clear();
    const rewild = useRewild();
    const slow = rewild.pickValley('coa');
    await rewild.pickValley('lamar');
    await slow;
    expect(rewild.wildlife.value).not.toBeNull();
    expect(rewild.valleyId.value).toBe('lamar');
  });
});

it('gives everyone the same luck on the same day', () => {
  expect(todaysSeed(new Date(2026, 5, 15, 9))).toBe(todaysSeed(new Date(2026, 5, 15, 21)));
  expect(todaysSeed(new Date(2026, 5, 15))).not.toBe(todaysSeed(new Date(2026, 5, 16)));
  expect(todaysSeed()).toBe(todaysSeed(new Date()));
});
