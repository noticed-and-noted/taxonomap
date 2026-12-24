// @vitest-environment jsdom
/** Closer Cousin's runs, words, links, saved best and shared picture. */
import { effectScope } from 'vue';
import type { EndedRun } from '~/composables/useCousinCard';
import { drawCousinCard } from '~/lib/closer-cousin/card';
import { gbifKeyOf, photoOf } from '~/lib/closer-cousin/photos';
import { QUESTIONS } from '~/lib/closer-cousin/questions';
import { challengeUrl, newSeed, readChallenge, roundsFor, type CousinRound } from '~/lib/closer-cousin/run';
import { SPECIES, type SpeciesId } from '~/lib/closer-cousin/species';
import {
  answerSentence,
  challengeMessage,
  challengeResult,
  dilemma,
  questionTitle,
  streakWords,
} from '~/lib/closer-cousin/words';
import type { ShareTheme } from '~/lib/share/compose';
import { memoryStorage } from './helpers/storage';

const loadPhoto = vi.hoisted(() => vi.fn());
vi.mock('~/lib/share/topSpecies', async (original) => ({ ...(await original<object>()), loadPhoto }));

const MUSHROOM: CousinRound = {
  ...QUESTIONS.find((question) => question.subject === 'flyAgaric')!,
  choices: ['oak', 'you'],
};

/** A 2D context that keeps the text drawn on it, each character 20 px wide. */
function fakeContext() {
  const texts: string[] = [];
  const context = {
    ...Object.fromEntries(
      ['fillRect', 'drawImage', 'beginPath', 'roundRect', 'clip', 'fill', 'save', 'restore'].map((name) => [
        name,
        vi.fn(),
      ]),
    ),
    fillText: (text: string) => texts.push(text),
    measureText: (text: string) => ({ width: text.length * 20 }),
  } as unknown as CanvasRenderingContext2D;
  return { context, texts };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', memoryStorage());
  loadPhoto.mockReset().mockResolvedValue(null);
});
afterEach(() => vi.unstubAllGlobals());

describe('a run', () => {
  it('asks every question once, the easy ones first', () => {
    const rounds = roundsFor(42);
    expect(new Set(rounds.map((round) => round.note)).size).toBe(QUESTIONS.length);
    const order = ['warm-up', 'tricky', 'brutal'];
    const difficulties = rounds.map((round) => order.indexOf(round.difficulty));
    expect(difficulties).toEqual(difficulties.toSorted());
  });

  it('is the same for the same seed, and puts the answer on either side', () => {
    expect(roundsFor(7)).toEqual(roundsFor(7));
    expect(roundsFor(7)).not.toEqual(roundsFor(8));
    const answersOnLeft = roundsFor(7).filter((round) => round.choices[0] === round.closer).length;
    expect(answersOnLeft).toBeGreaterThan(QUESTIONS.length / 4);
    expect(answersOnLeft).toBeLessThan((QUESTIONS.length * 3) / 4);
  });

  it('travels in a link', () => {
    const challenge = { seed: newSeed(), streakToBeat: 7 };
    const url = new URL(challengeUrl('https://app.example', challenge));
    expect(url.pathname).toBe('/closer-cousin/');
    expect(readChallenge(url.search)).toEqual(challenge);
  });

  it.each(['', '?run=abc', '?run=ABC&beat=1', '?run=zzzzzz&beat=1', '?run=abc&beat=999', '?run=abc&beat=-1'])(
    'ignores a garbled link (%s)',
    (search) => expect(readChallenge(search)).toBeNull(),
  );
});

describe('playing', () => {
  async function start(search = '') {
    const { useCousinRun } = await import('~/composables/useCousinRun');
    return useCousinRun(search);
  }

  it('counts right answers until a wrong one, and keeps the best', async () => {
    const run = await start('?run=abc&beat=3');
    const { $bestStreak } = await import('~/stores/closer-cousin');
    expect(run.challenge.value).toEqual({ seed: parseInt('abc', 36), streakToBeat: 3 });

    const first = run.round.value;
    run.goOn();
    expect(run.round.value).toBe(first);
    run.pick(first.closer);
    run.pick(first.farther);
    expect([run.status.value, run.streak.value, run.picked.value]).toEqual(['right', 1, first.closer]);

    run.goOn();
    run.pick(run.round.value.farther);
    expect([run.status.value, run.streak.value, $bestStreak.get()]).toEqual(['wrong', 1, 1]);

    run.restart();
    expect([run.status.value, run.streak.value, run.picked.value, run.challenge.value]).toEqual([
      'asking',
      0,
      null,
      null,
    ]);
  });

  it('finishes once every question is answered', async () => {
    const run = await start();
    for (const _question of QUESTIONS) {
      run.pick(run.round.value.closer);
      run.goOn();
    }
    expect([run.status.value, run.streak.value]).toEqual(['finished', QUESTIONS.length]);
  });
});

describe('the best streak', () => {
  it('is remembered, and never goes down', async () => {
    localStorage.setItem('closer-cousin-best', '5');
    const { $bestStreak, recordStreak } = await import('~/stores/closer-cousin');
    recordStreak(4);
    expect($bestStreak.get()).toBe(5);
    recordStreak(6);
    expect(localStorage.getItem('closer-cousin-best')).toBe('6');
  });

  it('starts at 0 when what was saved is nonsense, or storage is blocked', async () => {
    localStorage.setItem('closer-cousin-best', 'lots');
    expect((await import('~/stores/closer-cousin')).$bestStreak.get()).toBe(0);

    vi.resetModules();
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const { $bestStreak, recordStreak } = await import('~/stores/closer-cousin');
    recordStreak(2);
    expect($bestStreak.get()).toBe(2);
  });
});

describe('words', () => {
  it('ask, answer and challenge', () => {
    expect(questionTitle(MUSHROOM)).toBe('Which is the closer cousin of the fly agaric?');
    expect(dilemma(MUSHROOM)).toBe('Is the fly agaric closer to the English oak or you?');
    expect(answerSentence(MUSHROOM)).toBe('The fly agaric is closer to you than to the English oak.');
    expect(streakWords(0)).toBe('Out on the first question');
    expect(challengeMessage(7, MUSHROOM)).toBe(
      'Closer Cousin: 7 in a row. This one got me: Is the fly agaric closer to the English oak or you?',
    );
    expect(challengeMessage(103, null)).toContain('every question there is');
  });

  it('compare a run with the one it was challenged with', () => {
    expect(challengeResult(3, null)).toBeNull();
    expect(challengeResult(3, 2)).toBe('You beat their 2.');
    expect(challengeResult(3, 3)).toBe('You matched their 3.');
    expect(challengeResult(3, 4)).toBe('They got 4.');
  });
});

describe('photos', () => {
  it('cover every species but you, each openly licensed for cropping', () => {
    for (const id of Object.keys(SPECIES) as SpeciesId[]) {
      expect(gbifKeyOf(id)).toBeGreaterThan(0);
      if (id !== 'you') expect(photoOf(id)?.licence).toMatch(/^CC(0|-BY(-NC)?(-SA)?)$/);
    }
    expect(photoOf('you')).toBeUndefined();
  });
});

describe('the picture', () => {
  const theme = { sans: 'Sans', serif: 'Serif' } as ShareTheme;

  it('asks the question without answering it, and credits the photos', () => {
    const { context, texts } = fakeContext();
    const photo = { element: { naturalWidth: 10, naturalHeight: 10 }, creator: 'Ann', licence: 'CC-BY' } as never;
    const photos = new Map([['flyAgaric', photo]] as const);
    drawCousinCard({ context, theme }, { round: MUSHROOM, streak: 7, photos }, 'app.example');
    expect(texts).toEqual([
      'Closer Cousin',
      '7 in a row',
      'Which is the closer cousin of the fly agaric?',
      'EO',
      'English oak',
      'You',
      'You',
      'app.example/closer-cousin',
      'Photos: Ann (CC-BY), iNaturalist',
    ]);
  });

  it('wraps a long question, and does without photos', () => {
    const { context, texts } = fakeContext();
    const round = { ...MUSHROOM, subject: 'hummingbird' } as const;
    drawCousinCard({ context, theme }, { round, streak: 0, photos: new Map() }, 'app.example');
    expect(texts).toContain('Which is the closer cousin of the ruby-throated');
    expect(texts).toContain('hummingbird?');
    expect(texts.some((text) => text.startsWith('Photos'))).toBe(false);
  });
});

describe('sharing', () => {
  const RUN: EndedRun = { seed: 1, streak: 7, round: MUSHROOM, isLost: true };
  const context = fakeContext().context;
  let getContext: ReturnType<typeof vi.fn>;

  async function open(run = RUN) {
    const { useCousinCard } = await import('~/composables/useCousinCard');
    const scope = effectScope();
    return { scope, sharing: scope.run(() => useCousinCard(run))! };
  }

  beforeEach(() => {
    Object.assign(document, { fonts: { load: vi.fn(async () => []) } });
    getContext = vi.fn(() => context);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(getContext as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['x'], { type: 'image/png' })),
    );
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:card'), revokeObjectURL: vi.fn() });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(navigator, { share: undefined, canShare: undefined, clipboard: undefined });
  });

  it('makes the picture, and frees it when done', async () => {
    const { scope, sharing } = await open();
    await vi.waitFor(() => expect(sharing.cardUrl.value).toBe('blob:card'));
    scope.stop();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:card');
  });

  it('drops a picture that comes too late', async () => {
    const { scope } = await open();
    scope.stop();
    await vi.waitFor(() => expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalled());
    await Promise.resolve();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('sends the picture where files can be shared, and words and a link where they can’t', async () => {
    const share = vi.fn(async (_data: ShareData) => undefined);
    Object.assign(navigator, { share, canShare: () => true });
    const { sharing } = await open();
    await vi.waitFor(() => expect(sharing.cardUrl.value).not.toBeNull());
    await sharing.sendChallenge();
    expect(share.mock.lastCall![0]).toMatchObject({ url: sharing.url, files: [{ name: 'closer-cousin.png' }] });

    Object.assign(navigator, { canShare: undefined });
    await sharing.sendChallenge();
    expect(share.mock.lastCall![0]).not.toHaveProperty('files');
    expect(sharing.outcome.value).toBe('none');
  });

  it('copies the message where there is no share sheet, even without a picture', async () => {
    getContext.mockReturnValue(null);
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const { sharing } = await open({ ...RUN, isLost: false });
    await sharing.sendChallenge();
    expect(writeText.mock.lastCall![0]).toMatch(/every question there is.*\n.*run=1&beat=7$/);
    expect(sharing.outcome.value).toBe('copied');
    expect(sharing.cardUrl.value).toBeNull();
  });

  it('carries on when the picture can’t be made', async () => {
    loadPhoto.mockRejectedValue(new Error('offline'));
    const { sharing } = await open();
    await vi.waitFor(() => expect(loadPhoto).toHaveBeenCalled());
    expect(sharing.cardUrl.value).toBeNull();
  });

  it('says so when sharing fails, but not when it is called off', async () => {
    const share = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('closed', 'AbortError'))
      .mockRejectedValue(new Error('no'));
    Object.assign(navigator, { share });
    const { sharing } = await open();
    await sharing.sendChallenge();
    expect(sharing.outcome.value).toBe('none');
    await sharing.sendChallenge();
    expect(sharing.outcome.value).toBe('failed');
  });
});
