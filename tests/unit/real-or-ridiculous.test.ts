/** Real or Ridiculous: the names dealt, scoring, what is shared, what is remembered and the photos. */
import type { InatTaxon } from '~/lib/inat/client';
import {
  DAILY_NAMES,
  dailyCards,
  dailyShareText,
  puzzleNumber,
  rankFor,
  secondsAllowed,
  suddenDeathCards,
  suddenDeathShareText,
  type NameCard,
  type Outcome,
} from '~/lib/real-or-ridiculous/game';
import { MADE_UP_NAMES, REAL_NAMES } from '~/lib/real-or-ridiculous/names';
import { loadProgress, saveProgress, withOutcomes, type Progress } from '~/lib/real-or-ridiculous/progress';
import { memoryStorage } from './helpers/storage';

const getTaxa = vi.fn<(ids: readonly number[], signal?: AbortSignal) => Promise<Map<number, InatTaxon>>>();
vi.mock('~/lib/inat/client', async (original) => ({ ...(await original<object>()), getTaxa }));

const LINK = 'https://app.test/real-or-ridiculous/';
const NAME_COUNT = REAL_NAMES.length + MADE_UP_NAMES.length;
const REAL_CARD: NameCard = { isReal: true, ...REAL_NAMES[0]! };
const MADE_UP_CARD: NameCard = { isReal: false, ...MADE_UP_NAMES[0]! };
const outcomesOf = (right: number, total = DAILY_NAMES): Outcome[] =>
  Array.from({ length: total }, (_item, index) => (index < right ? 'right' : 'wrong'));

describe('the names', () => {
  it('are each listed once, whichever side they are on', () => {
    const names = [...REAL_NAMES, ...MADE_UP_NAMES].map(({ name }) => name.toLowerCase());
    expect(new Set(names).size).toBe(NAME_COUNT);
    expect(new Set(REAL_NAMES.map(({ key }) => key)).size).toBe(REAL_NAMES.length);
    expect(new Set(REAL_NAMES.map(({ inatId }) => inatId)).size).toBe(REAL_NAMES.length);
  });
});

describe('the deal', () => {
  it('numbers puzzles by the local calendar day, from 1', () => {
    expect(puzzleNumber(new Date(2026, 11, 24, 0, 5))).toBe(1);
    expect(puzzleNumber(new Date(2026, 11, 24, 23, 55))).toBe(1);
    expect(puzzleNumber(new Date(2027, 0, 1))).toBe(9);
    expect(puzzleNumber(new Date(2020, 0, 1))).toBe(1);
  });

  it('gives everyone the same ten names on a day, and repeats none until the names run out', () => {
    expect(dailyCards(3)).toEqual(dailyCards(3));
    const days = Math.floor(NAME_COUNT / DAILY_NAMES);
    const cycle = Array.from({ length: days }, (_item, index) => dailyCards(index + 1)).flat();
    expect(new Set(cycle.map(({ name }) => name)).size).toBe(days * DAILY_NAMES);
    // The next time round is in another order.
    expect(dailyCards(days + 1)).toHaveLength(DAILY_NAMES);
    expect(dailyCards(days + 1)).not.toEqual(dailyCards(1));
  });

  it('mixes real and made-up names every day of the first year', () => {
    for (let puzzle = 1; puzzle <= 365; puzzle++) {
      const realCount = dailyCards(puzzle).filter(({ isReal }) => isReal).length;
      expect(realCount, `puzzle ${puzzle}`).toBeGreaterThan(0);
      expect(realCount, `puzzle ${puzzle}`).toBeLessThan(DAILY_NAMES);
    }
  });

  it("deals every name but today's in Sudden death", () => {
    const todays = new Set(dailyCards(1).map(({ name }) => name));
    const names = suddenDeathCards(1).map(({ name }) => name);
    expect(new Set(names).size).toBe(NAME_COUNT - DAILY_NAMES);
    expect(names.some((name) => todays.has(name))).toBe(false);
    expect(suddenDeathCards(1, () => 0)).toEqual(suddenDeathCards(1, () => 0));
  });

  it('allows the same time for each daily name, and ever less in Sudden death', () => {
    expect([0, 9].map((answered) => secondsAllowed('daily', answered))).toEqual([7, 7]);
    expect([0, 4, 5, 20, 100].map((answered) => secondsAllowed('sudden-death', answered))).toEqual([7, 7, 6, 3, 3]);
  });
});

describe('sharing', () => {
  it('ranks every score', () => {
    expect([0, 1, 2, 5, 7, 9, 10].map((score) => rankFor(score).title)).toEqual([
      'Smooth-head blobfish',
      'Smooth-head blobfish',
      'Sad flycatcher',
      'Strange weaver',
      'Handsome fruiteater',
      'Shining sunbeam',
      'Marvellous spatuletail',
    ]);
  });

  it('never ranks a player as a name the game asks about', () => {
    const asked = new Set(REAL_NAMES.map(({ name }) => name));
    for (let score = 0; score <= DAILY_NAMES; score++) expect(asked.has(rankFor(score).title)).toBe(false);
  });

  it("gives none of the day's names away", () => {
    const outcomes: Outcome[] = [...outcomesOf(7, 8), 'late', 'right'];
    expect(dailyShareText(4, outcomes, LINK)).toBe(
      `Real or Ridiculous #4: 8/10\n✅✅✅✅✅✅✅❌⏰✅\nI am a shining sunbeam, which is a real animal.\n${LINK}`,
    );
  });

  it('confesses what ended a game of Sudden death', () => {
    const lines = (...args: Parameters<typeof suddenDeathShareText>) => suddenDeathShareText(...args).split('\n');
    expect(lines(1, { card: REAL_CARD, outcome: 'wrong' }, LINK)).toEqual([
      'Real or Ridiculous: I called 1 name right in a row.',
      `Then I refused to believe in “${REAL_CARD.name}”, which is real.`,
      LINK,
    ]);
    expect(lines(6, { card: MADE_UP_CARD, outcome: 'wrong' }, LINK)[0]).toContain('6 names');
    expect(lines(6, { card: MADE_UP_CARD, outcome: 'wrong' }, LINK)[1]).toContain('which is not a thing');
    expect(lines(6, { card: MADE_UP_CARD, outcome: 'late' }, LINK)[1]).toContain('I froze');
    expect(lines(148, null, LINK)[1]).toBe('Then it ran out of names.');
  });
});

describe('progress', () => {
  const NOTHING: Progress = { puzzle: 5, outcomes: [], streak: 0, streakPuzzle: 0, best: 0 };

  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the day's answers for the day, and the best run for good", () => {
    expect(loadProgress(5)).toEqual(NOTHING);
    saveProgress({ ...NOTHING, outcomes: ['right', 'late'], best: 12 });
    expect(loadProgress(5)).toMatchObject({ outcomes: ['right', 'late'], best: 12 });
    expect(loadProgress(6)).toMatchObject({ puzzle: 6, outcomes: [], best: 12 });
  });

  it('counts days in a row once a day is finished, until one is missed', () => {
    const started = withOutcomes(NOTHING, 'daily', outcomesOf(9, 9));
    expect(started).toMatchObject({ streak: 0 });
    const finished = withOutcomes(started, 'daily', outcomesOf(9));
    expect(finished).toMatchObject({ streak: 1, streakPuzzle: 5 });
    saveProgress(finished);
    expect(loadProgress(5).streak).toBe(1);
    expect(loadProgress(6).streak).toBe(1);
    expect(loadProgress(7).streak).toBe(0);
  });

  it('only ever raises the best run', () => {
    const better = withOutcomes(NOTHING, 'sudden-death', outcomesOf(4, 5));
    expect(better).toEqual({ ...NOTHING, best: 4 });
    expect(withOutcomes(better, 'sudden-death', outcomesOf(1, 2)).best).toBe(4);
  });

  it.each([
    ['not JSON', '{'],
    ['not an object', '3'],
    ['a count that is not one', JSON.stringify({ ...NOTHING, best: -1 })],
    ['no answers', JSON.stringify({ ...NOTHING, outcomes: 'right' })],
    ['too many answers', JSON.stringify({ ...NOTHING, outcomes: outcomesOf(11, 11) })],
    ['an unknown answer', JSON.stringify({ ...NOTHING, outcomes: ['maybe'] })],
  ])('starts afresh from %s', (_what, stored) => {
    localStorage.setItem('real-or-ridiculous', stored);
    expect(loadProgress(5)).toEqual(NOTHING);
  });

  it('plays on without storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => saveProgress(NOTHING)).not.toThrow();
    expect(loadProgress(5)).toEqual(NOTHING);
  });
});

describe('namePhotos', () => {
  const signal = new AbortController().signal;
  const realCards = REAL_NAMES.slice(0, 3).map((name): NameCard => ({ isReal: true, ...name }));
  const taxon = (id: number, licence: string | null): [number, InatTaxon] => [
    id,
    {
      id,
      name: 'Any',
      rank_level: 10,
      taxon_photos: [{ photo: { id, url: `https://photos.test/${id}/square.jpg`, license_code: licence } }],
    },
  ];
  const load = async (cards: NameCard[]) => (await import('~/lib/real-or-ridiculous/photos')).namePhotos(cards, signal);

  it('asks once for the real names, leaving out species with no photo to show', async () => {
    const [licensed, reserved] = realCards.map((card) => (card.isReal ? card.inatId : 0));
    getTaxa.mockResolvedValueOnce(new Map([taxon(licensed!, 'cc-by'), taxon(reserved!, null)]));
    const photos = await load([MADE_UP_CARD, ...realCards]);
    expect(getTaxa).toHaveBeenCalledExactlyOnceWith(
      REAL_NAMES.slice(0, 3).map(({ inatId }) => inatId),
      signal,
    );
    expect([...photos.keys()]).toEqual([realCards[0]!.name]);
  });

  it('asks nothing for made-up names, and does without when the request fails', async () => {
    getTaxa.mockClear();
    expect((await load([MADE_UP_CARD])).size).toBe(0);
    expect(getTaxa).not.toHaveBeenCalled();
    getTaxa.mockRejectedValueOnce(new TypeError('offline'));
    expect((await load(realCards)).size).toBe(0);
  });
});
