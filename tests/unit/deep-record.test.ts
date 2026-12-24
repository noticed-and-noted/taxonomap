/** Deep Record's rules: judging answers, turning records into depth, the day's questions, streaks and sharing. */
import { MIN_RECORDS, type AnswerFile, type AnswerRow } from '~/lib/deep-record/answers';
import { answerDepth, DEEPEST_ANSWER_M, DEEPEST_M, zoneAt } from '~/lib/deep-record/depth';
import { diveNumber, diveQuestions, recordDive, shareText, totalDepth, type DiveResult } from '~/lib/deep-record/dive';
import { loadAnswers } from '~/lib/deep-record/load';
import { recordsLink } from '~/lib/deep-record/map-link';
import { isOneSlipApart, judgeAnswer } from '~/lib/deep-record/matching';
import { QUESTIONS, THEMES } from '~/lib/deep-record/questions';

const FILE: AnswerFile = {
  counted: '2026-12-24',
  answers: [
    [1, 'Red Fox', 'Vulpes vulpes', 100_000, ['Fox', 'Silver Fox']],
    [2, 'Common Hedgehog', 'Erinaceus europaeus', 50_000, ['Hedgepig']],
    [3, 'Common Pipistrelle', 'Pipistrellus pipistrellus', 40_000, ['Pipistrelle Bat']],
    [4, 'Grey Seal', 'Halichoerus grypus', 9_000, ['Atlantic Seal']],
    [5, 'Common Seal', 'Phoca vitulina', 8_000, ['Harbour Seal']],
    [6, "Bechstein's Bat", 'Myotis bechsteinii', 500],
    [7, 'Arctic Fox', 'Vulpes lagopus', 100, ['Fox', 'Silver Fox']],
    [8, 'Mountain Hare', 'Lepus timidus', 50],
  ],
  strays: ['Cheetah', 'Northern Raccoon'],
};

const answerOf = (text: string) => {
  const verdict = judgeAnswer(text, FILE);
  return verdict.kind === 'match' ? verdict.answer[0] : verdict.kind;
};

describe('judgeAnswer', () => {
  it.each([
    ['red fox', 1],
    ['  The RED-FOX ', 1],
    ['Vulpes lagopus', 7],
    ['hedge pig', 2],
    ['Bechsteins bat', 6],
    ['bechstein’s bat', 6],
    ['gray seal', 4],
    ['harbour seal', 5],
  ])('takes any of a species’ names, however it is written: %s', (text, key) => {
    expect(answerOf(text)).toBe(key);
  });

  it.each([
    ['hedgehog', 2],
    ['hedgehogs', 2],
    ['hare', 8],
    ['pig', 'unknown'],
  ])('takes the end of a name only one species has: %s', (text, expected) => {
    expect(answerOf(text)).toBe(expected);
  });

  it('gives a name several species share to the most recorded, and hands back a group', () => {
    expect(answerOf('fox')).toBe(1);
    expect(answerOf('silver fox')).toBe(1);
    expect(answerOf('seal')).toBe('ambiguous');
  });

  it('takes a name without its last word, if that leaves one species', () => {
    expect(answerOf('mountain')).toBe(8);
    expect(answerOf('common')).toBe('ambiguous');
  });

  it('hands back a group’s name even when one species has no other, unless that is the best known', () => {
    const trout: AnswerRow[] = [
      [1, 'Brown Trout', 'Salmo trutta', 900],
      [2, 'Rainbow Trout', 'Oncorhynchus mykiss', 800],
      [3, 'Brook Trout', 'Salvelinus fontinalis', 700],
    ];
    const plain: AnswerRow = [4, 'Trout', 'Salmo macrostigma', 20];
    expect(judgeAnswer('trout', { counted: '', answers: [...trout, plain] }).kind).toBe('ambiguous');
    expect(judgeAnswer('trout', { counted: '', answers: [plain, ...trout] })).toMatchObject({ answer: plain });
    expect(judgeAnswer('trout', { counted: '', answers: [...trout.slice(1), plain] })).toMatchObject({ answer: plain });
  });

  it('looks at the end of other names last', () => {
    const answers: AnswerRow[] = [[1, 'Orca', 'Orcinus orca', 90, ['Killer Whale']]];
    expect(judgeAnswer('whale', { counted: '', answers })).toMatchObject({ kind: 'match', isRespelt: false });
  });

  it('forgives one slip, but not two, a short word, or one between two species', () => {
    expect(judgeAnswer('Bechstien’s bat', FILE)).toMatchObject({ kind: 'match', isRespelt: true });
    expect(answerOf('mountain hair')).toBe('unknown');
    expect(answerOf('fix')).toBe('unknown');
    expect(answerOf('silver fix')).toBe('ambiguous');
    expect(answerOf('bed fox')).toBe('unknown');
  });

  it('names a stray, and turns down anything else', () => {
    expect(judgeAnswer('cheetah', FILE)).toEqual({ kind: 'stray', name: 'Cheetah' });
    expect(judgeAnswer('raccoon', FILE)).toEqual({ kind: 'stray', name: 'Northern Raccoon' });
    expect(answerOf('unicorn')).toBe('unknown');
    expect(answerOf(' … ')).toBe('unknown');
    expect(judgeAnswer('cheetah', { ...FILE, strays: undefined } as unknown as AnswerFile).kind).toBe('unknown');
  });
});

describe('isOneSlipApart', () => {
  it.each([
    ['robin', 'robin', true],
    ['robin', 'robbin', true],
    ['robin', 'rbin', true],
    ['robin', 'rabin', true],
    ['robin', 'roibn', true],
    ['robin', 'rabbin', false],
    ['robin', 'nibor', false],
    ['robin', 'rob', false],
  ])('%s and %s: %s', (first, second, expected) => {
    expect(isOneSlipApart(first, second)).toBe(expected);
  });
});

describe('depth', () => {
  it('runs from just under the surface to the seabed as records fall', () => {
    const depths = FILE.answers.map(([, , , records]) => answerDepth(records, FILE.answers));
    expect(depths[0]).toBe(187);
    expect(depths.at(-1)).toBe(DEEPEST_ANSWER_M);
    expect(depths).toEqual([...depths].sort((left, right) => left - right));
  });

  it('sends the only answer to the seabed, and five of those to the bottom of the ocean', () => {
    expect(answerDepth(100_000, FILE.answers.slice(0, 1))).toBe(DEEPEST_ANSWER_M);
    expect(DEEPEST_ANSWER_M * THEMES.length).toBe(DEEPEST_M);
  });

  it('names the ocean zone', () => {
    expect([0, 200, 201, 4000, 4001, DEEPEST_M].map(zoneAt)).toEqual([
      'Surface',
      'Sunlight zone',
      'Twilight zone',
      'Midnight zone',
      'Abyss',
      'Ocean trenches',
    ]);
  });
});

describe('the day’s dive', () => {
  it('is numbered by the player’s own date', () => {
    expect(diveNumber(new Date(2026, 11, 24, 0, 1))).toBe(1);
    expect(diveNumber(new Date(2026, 11, 24, 23, 59))).toBe(1);
    expect(diveNumber(new Date(2027, 0, 1))).toBe(9);
    expect(diveNumber()).toBeTypeOf('number');
  });

  it('asks every question once a round, and never the same five again within a year', () => {
    const roundLength = THEMES[0]!.length;
    expect(THEMES.every((questions) => questions.length === roundLength)).toBe(true);
    const round = Array.from({ length: roundLength }, (_unused, day) => diveQuestions(day + 1)).flat();
    expect(new Set(round).size).toBe(QUESTIONS.length);
    const year = Array.from({ length: roundLength * roundLength }, (_unused, day) =>
      diveQuestions(day + 1)
        .map(({ id }) => id)
        .join(),
    );
    expect(new Set(year).size).toBe(year.length);
  });

  it('still has questions when the clock is wrong', () => {
    expect(diveQuestions(-40).every(Boolean)).toBe(true);
  });
});

describe('recordDive', () => {
  it('keeps a streak through one missed day, and starts again after two', () => {
    const first = recordDive(null, 5, 3000);
    expect(first).toEqual({ lastDive: 5, streak: 1, deepest: 3000 });
    const second = recordDive(first, 7, 2000);
    expect(second).toEqual({ lastDive: 7, streak: 2, deepest: 3000 });
    expect(recordDive(second, 10, 4000)).toEqual({ lastDive: 10, streak: 1, deepest: 4000 });
    expect(recordDive(second, 7, 9000)).toBe(second);
  });
});

describe('sharing', () => {
  const result = (depth: number): DiveResult => ({
    questionId: 'cats',
    depth,
    answer: { key: 1, name: 'Secret Cat', scientificName: 'Felis secreta', records: 5 },
  });
  const results = [result(187), result(700), result(1200), result(2187), { ...result(0), answer: null }];

  it('gives the depth and a marker for each question, but no answers', () => {
    expect(totalDepth(results)).toBe(4274);
    expect(shareText({ number: 3, isUntimed: false, results }, 'https://example.org/play')).toBe(
      'Deep Record #3: 4,274 m\n🦆🐟🦑🦀🫧\nhttps://example.org/play',
    );
    expect(shareText({ number: 3, isUntimed: true, results }, '')).toContain('4,274 m (no timer)');
  });
});

describe('recordsLink', () => {
  it('opens the map on the records the question counted', () => {
    const cats = QUESTIONS.find(({ id }) => id === 'cats')!;
    const params = new URLSearchParams(recordsLink(5219404, cats).slice(2));
    expect(params.get('taxon')).toBe('5219404');
    expect(params.get('when')).toBe('y:1990..');
    expect(params.get('basis')).not.toMatch(/FOSSIL|LIVING/);
    expect(params.has('view')).toBe(false);
  });

  it('opens over the country a question asks about', () => {
    const ukMammals = QUESTIONS.find(({ id }) => id === 'uk-mammals')!;
    expect(new URLSearchParams(recordsLink(1, ukMammals).slice(2)).get('view')).toBe('-3,55,4.5');
  });
});

describe('answer lists', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('are fetched by question, and a missing one is an error', async () => {
    const fetchMock = vi.fn(async () => Response.json(FILE));
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadAnswers('cats')).resolves.toEqual(FILE);
    expect(fetchMock).toHaveBeenCalledWith('/data/deep-record/cats.json');
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(loadAnswers('cats')).rejects.toThrow('cats');
  });

  it('are built for every question, in order and free of strays', async () => {
    const { GET, getStaticPaths } = await import('~/pages/data/deep-record/[question].json');
    expect(getStaticPaths()).toHaveLength(QUESTIONS.length);
    for (const { id, strays = [] } of QUESTIONS) {
      const response = await GET({ params: { question: id } } as unknown as Parameters<typeof GET>[0]);
      const { answers } = (await response.json()) as AnswerFile;
      const counts = answers.map(([, , , records]) => records);
      expect(answers.length, id).toBeGreaterThanOrEqual(10);
      expect(counts, id).toEqual([...counts].sort((left, right) => right - left));
      expect(counts.at(-1), id).toBeGreaterThanOrEqual(MIN_RECORDS);
      expect(
        answers.filter(([key]) => strays.includes(key)),
        id,
      ).toEqual([]);
    }
  });
});
