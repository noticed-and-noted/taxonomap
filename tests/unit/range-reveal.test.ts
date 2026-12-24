/** Range Reveal's rules: the day's puzzle, how a guess is judged, the hints, the suggestions and the shared result. */
import { readFileSync } from 'node:fs';
import type { NameHit } from '~/lib/gbif';
import {
  CORRECT,
  gameStatus,
  judgeGuess,
  MAX_GUESSES,
  monthDirection,
  NOTHING_SHARED,
  recordsDirection,
  SKIPPED_TURN,
  type Guess,
} from '~/lib/range-reveal/guess';
import { hintedGroup, openHints } from '~/lib/range-reveal/hints';
import { LINEAGE_RANKS, puzzleAt, puzzleDate, puzzleNumberOn, PUZZLES, type Puzzle } from '~/lib/range-reveal/puzzles';
import { resultText } from '~/lib/range-reveal/result';
import { suggestedSpecies } from '~/lib/range-reveal/search';
import { facets, stubNetwork } from './helpers/network';

afterEach(() => vi.unstubAllGlobals());

const byName = (name: string): Puzzle => PUZZLES.find(({ commonName }) => commonName === name)!;
const robin = byName('European Robin');
const cobra = byName('King Cobra');

const hit = (key: number, commonName?: string): NameHit => ({
  key,
  scientificName: 'Some species',
  ...(commonName && { commonName }),
  rank: 'SPECIES',
  source: 'index',
});
const turn = (closeness: number, more: Partial<Guess> = {}): Guess => ({ ...SKIPPED_TURN, key: 1, closeness, ...more });

describe('the puzzles', () => {
  it('hold every listed species once, with what the clues need', () => {
    const listed = readFileSync('src/data/range-reveal/answers.csv', 'utf8').trim().split('\n').slice(1);
    expect(PUZZLES.map(({ commonName }) => commonName)).toEqual(listed.map((line) => line.split(',')[1]));
    expect(new Set(PUZZLES.map(({ key }) => key)).size).toBe(PUZZLES.length);
    for (const puzzle of PUZZLES) {
      expect(puzzle.lineage).toHaveLength(LINEAGE_RANKS.length);
      expect(puzzle.lineage[LINEAGE_RANKS.indexOf('family')], puzzle.commonName).not.toBeNull();
      expect(puzzle.month).toBeGreaterThanOrEqual(1);
      expect(puzzle.month).toBeLessThanOrEqual(12);
      expect(puzzle.countries[0]![1], puzzle.commonName).toBeGreaterThanOrEqual(0.05);
    }
  });

  it('change at the player’s midnight, start over after the last, and never go before the first', () => {
    expect(puzzleNumberOn(new Date(2026, 11, 1, 0, 0))).toBe(1);
    expect(puzzleNumberOn(new Date(2026, 11, 24, 23, 59))).toBe(24);
    expect(puzzleNumberOn(new Date(2026, 11, 25, 0, 0))).toBe(25);
    expect(puzzleNumberOn(new Date(2020, 0, 1))).toBe(1);
    expect(puzzleAt(1)).toBe(PUZZLES[0]);
    expect(puzzleAt(PUZZLES.length + 1)).toBe(PUZZLES[0]);
    expect(puzzleDate(24)).toBe('24 December');
  });
});

describe('judging a guess', () => {
  const usage = (keys: Record<string, number>) => ({ key: 7, scientificName: 'x', rank: 'SPECIES', ...keys });
  /** GBIF with one species, in `keys`' groups, and its records by month. */
  const gbif = (keys: Record<string, number>, months: [number, number][]) =>
    stubNetwork((url) => {
      if (url.pathname.startsWith('/v1/species/')) return usage(keys);
      return facets(500, 'MONTH', months);
    });

  it('knows the answer without asking GBIF', async () => {
    const calls = gbif({}, []);
    await expect(judgeGuess(hit(robin.key), robin)).resolves.toMatchObject({
      closeness: CORRECT,
      name: 'European Robin',
    });
    expect(calls).toEqual([]);
  });

  it('takes a name GBIF files under the answer as right', async () => {
    gbif({ speciesKey: robin.key }, []);
    expect((await judgeGuess(hit(990001), robin)).closeness).toBe(CORRECT);
  });

  it('finds the closest shared group, the mapped records and the busiest month', async () => {
    const calls = gbif({ kingdomKey: 1, phylumKey: 44, classKey: 212, orderKey: 729, familyKey: 5 }, [
      [3, 100],
      [5, 400],
    ]);
    await expect(judgeGuess(hit(990002, 'Some Bird'), robin)).resolves.toEqual({
      key: 990002,
      name: 'Some Bird',
      scientificName: 'Some species',
      closeness: LINEAGE_RANKS.indexOf('order'),
      sharedKey: 729,
      sharedName: 'Passeriformes',
      records: 500,
      month: 5,
    });
    const search = calls.find((url) => url.pathname === '/v1/occurrence/search')!;
    expect(search.searchParams.get('hasCoordinate')).toBe('true');
  });

  it('copes with ranks GBIF leaves out, nothing shared, no dates and no common name', async () => {
    gbif({ kingdomKey: 6 }, []);
    await expect(judgeGuess(hit(990003), cobra)).resolves.toMatchObject({
      name: 'Some species',
      closeness: NOTHING_SHARED,
      sharedKey: null,
      sharedName: null,
      month: null,
    });
  });

  it('reads an answer with no month counts as undated', async () => {
    stubNetwork((url) =>
      url.pathname.startsWith('/v1/species/') ? usage({ kingdomKey: 6 }) : { ...facets(0, 'MONTH', []), facets: [] },
    );
    expect((await judgeGuess(hit(990004), cobra)).month).toBeNull();
  });

  it('points towards the answer’s records and month', () => {
    const at = (records: number) => recordsDirection(turn(0, { records }), robin);
    expect([at(1), at(robin.records * 1.05), at(robin.records * 3)]).toEqual(['up', 'same', 'down']);
    expect([1, robin.month, 12].map((month) => monthDirection(month, robin))).toEqual(['up', 'same', 'down']);
  });

  it('ends on the answer or the last guess', () => {
    expect(gameStatus([])).toBe('playing');
    expect(gameStatus([turn(2), turn(CORRECT)])).toBe('won');
    expect(gameStatus(Array<Guess>(MAX_GUESSES).fill(SKIPPED_TURN))).toBe('lost');
  });
});

describe('hints', () => {
  const noNames = () => undefined;

  it('open one a turn', () => {
    expect(openHints(robin, [], noNames)).toEqual([]);
    const hints = openHints(byName('European Pied Flycatcher'), Array<Guess>(5).fill(SKIPPED_TURN), noNames);
    expect(hints.map(({ id }) => id)).toEqual(['where', 'when', 'group', 'letters', 'photo']);
    expect(hints[0]!.text).toMatch(/^Recorded most in Finland \(\d+%\), Sweden \(\d+%\) and Spain \(\d+%\)\.$/);
    expect(hints[1]!.text).toMatch(/^\d+% of its records are from June, its busiest month\.$/);
    expect(hints[2]!.text).toBe('It belongs to Aves.');
    expect(hints[3]!.text).toBe('E······· P··· F·········');
  });

  it('names a group with its common name where that is known', () => {
    const hints = openHints(robin, Array<Guess>(3).fill(SKIPPED_TURN), (key) => (key === 212 ? 'Birds' : undefined));
    expect(hints[2]!.text).toBe('It belongs to Aves (Birds).');
  });

  it('give a group one rank closer than the first three turns, down to the family', () => {
    expect(hintedGroup(robin, [turn(2), turn(0)]).name).toBe('Passeriformes');
    expect(hintedGroup(robin, [turn(5)]).name).toBe('Muscicapidae');
    // The fourth turn comes after the hint has opened, so it doesn't change it.
    expect(hintedGroup(robin, [turn(0), turn(0), turn(0), turn(3)]).name).toBe('Aves');
    // GBIF gives reptiles no order.
    expect(hintedGroup(cobra, [turn(2)]).name).toBe('Elapidae');
  });
});

describe('suggestions', () => {
  it('offer every answer by either name, even with nothing from the search', () => {
    for (const { key, commonName, scientificName } of PUZZLES) {
      for (const name of [commonName, scientificName]) {
        expect(suggestedSpecies([], name, new Set(), 12)[0]?.key, name).toBe(key);
      }
    }
  });

  it('keep to species not yet guessed, best match first, up to the most asked for', () => {
    const genus: NameHit = { ...hit(1, 'European Robins'), rank: 'GENUS' };
    const other = hit(2, 'European Robin Thing');
    expect(suggestedSpecies([genus, other], 'european robin', new Set(), 5).map(({ key }) => key)).toEqual([
      robin.key,
      2,
    ]);
    expect(suggestedSpecies([other], 'european robin', new Set([robin.key]), 5)).toEqual([other]);
    expect(suggestedSpecies([], 'eu', new Set(), 1)).toHaveLength(1);
    expect(suggestedSpecies([other], 'e', new Set(), 5)).toEqual([]);
  });
});

describe('the result to share', () => {
  it('gives the score and a square a turn, and never the species', () => {
    const link = 'https://site.test/play/range-reveal/?puzzle=1';
    const text = resultText(1, [SKIPPED_TURN, turn(2), turn(4), turn(CORRECT, { name: 'European Robin' })], link);
    expect(text).toBe(`Range Reveal 1: 4/6\n⬛🟨🟥🟩\n${link}`);
    expect(resultText(2, Array<Guess>(6).fill(turn(0)), link)).toContain('X/6\n⬜⬜⬜⬜⬜⬜');
  });
});
