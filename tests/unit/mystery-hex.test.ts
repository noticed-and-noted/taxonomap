/** Mystery Hex: distances and directions, the day's puzzle, a round's rules and what the browser remembers of it. */
import puzzles from '~/data/mystery-hex/puzzles.json';
import { directionTo, distanceKm, type Place } from '~/lib/mystery-hex/geo';
import { exploreHexPath, loadPuzzle, puzzleNumber } from '~/lib/mystery-hex/puzzles';
import { cluesShown, MAX_GUESSES, roundStatus, shareText } from '~/lib/mystery-hex/round';
import { $guesses, $playerRecord, addGuess, countRound, openRound } from '~/stores/mystery-hex';
import { memoryStorage } from './helpers/storage';

const LONDON: Place = [-0.1, 51.5];
const PARIS: Place = [2.35, 48.86];
const SYDNEY: Place = [151.2, -33.9];

describe('distance and direction', () => {
  it('measures along the globe', () => {
    expect(distanceKm(LONDON, PARIS)).toBeCloseTo(341, -1);
    expect(distanceKm(LONDON, LONDON)).toBe(0);
    expect(distanceKm([0, 0], [180, 0])).toBeCloseTo(20015, -1);
  });

  it('names the way to set off, across the antimeridian too', () => {
    expect(directionTo(LONDON, PARIS).name).toBe('south-east');
    expect(directionTo([0, 0], [0, 40])).toEqual({ name: 'north', arrow: '↑' });
    expect(directionTo([0, 0], [-1, 40]).name).toBe('north');
    expect(directionTo([175, 0], [-175, 0]).name).toBe('east');
    expect(directionTo([-175, 0], [175, 0]).name).toBe('west');
  });
});

describe('the day’s puzzle', () => {
  it('counts days by the viewer’s own clock, from 1', () => {
    expect(puzzleNumber(new Date(2026, 11, 24, 0, 5))).toBe(1);
    expect(puzzleNumber(new Date(2026, 11, 24, 23, 55))).toBe(1);
    expect(puzzleNumber(new Date(2026, 11, 25, 0, 5))).toBe(2);
    expect(puzzleNumber(new Date(2027, 6, 1, 12))).toBe(190);
    expect(puzzleNumber(new Date(2026, 0, 1))).toBe(1);
  });

  it('starts again after the last one', async () => {
    const first = await loadPuzzle(1);
    expect(first.name).toBe(puzzles[0]!.name);
    expect(await loadPuzzle(puzzles.length + 1)).toBe(first);
  });

  it('opens its hexagon in Explore', async () => {
    const puzzle = { ...(await loadPuzzle(1)), centre: [18.5, -34] as const };
    expect(exploreHexPath(puzzle)).toBe('/?panel=hex&hex=18.5000,-34.0000,4&view=18.50,-34.00,4.5');
  });
});

describe('the puzzles', () => {
  it.each(puzzles.map((puzzle) => [puzzle.name, puzzle] as const))('%s can be played', (_name, puzzle) => {
    expect(puzzle.clues).toHaveLength(MAX_GUESSES);
    expect(new Set(puzzle.clues.map(({ key }) => key)).size).toBe(MAX_GUESSES);
    const shares = puzzle.clues.map(({ share }) => share);
    expect(shares).toEqual([...shares].sort((left, right) => left - right));
    expect(shares.at(-1)).toBeLessThanOrEqual(1);
    expect(puzzle.ring[0]).toEqual(puzzle.ring.at(-1));
  });

  it('are each somewhere else', () => {
    expect(new Set(puzzles.map(({ name }) => name)).size).toBe(puzzles.length);
  });
});

describe('a round', () => {
  const misses = Array.from({ length: MAX_GUESSES }, () => SYDNEY);

  it('ends when the hexagon is found or the guesses run out', () => {
    expect(roundStatus([], LONDON)).toBe('playing');
    expect(roundStatus([SYDNEY, PARIS], LONDON)).toBe('playing');
    expect(roundStatus([SYDNEY, [0.5, 52]], LONDON)).toBe('found');
    expect(roundStatus(misses, LONDON)).toBe('missed');
  });

  it('gives a clue for each miss, and all of them at the end', () => {
    expect(cluesShown([], LONDON)).toBe(1);
    expect(cluesShown([SYDNEY, PARIS], LONDON)).toBe(3);
    expect(cluesShown([LONDON], LONDON)).toBe(MAX_GUESSES);
    expect(cluesShown(misses, LONDON)).toBe(MAX_GUESSES);
  });

  it('is shared as squares, without the answer', () => {
    const url = 'https://app.taxonomap.com/play/mystery-hex/';
    expect(shareText(7, [SYDNEY, [30, 50], PARIS, LONDON], LONDON, url)).toBe(`Mystery Hex 7 · 4/5\n🟥🟧🟨🟩\n${url}`);
    expect(shareText(7, misses, LONDON, url)).toContain('X/5');
  });
});

describe('what the browser remembers', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('takes a round up again on the same day only', () => {
    openRound(3);
    addGuess(3, SYDNEY);
    $guesses.set([]);
    openRound(3);
    expect($guesses.get()).toEqual([SYDNEY]);
    openRound(4);
    expect($guesses.get()).toEqual([]);
  });

  it('starts afresh from anything it can’t read', () => {
    localStorage.setItem('mystery-hex-round', '{"number":3,"guesses":"none"}');
    localStorage.setItem('mystery-hex-record', 'not json');
    openRound(3);
    expect($guesses.get()).toEqual([]);
    expect($playerRecord.get().played).toBe(0);
  });

  it('counts each round once, and forgives one missed day in a streak', () => {
    openRound(1);
    countRound(1, 'found');
    countRound(1, 'found');
    expect($playerRecord.get()).toEqual({ played: 1, found: 1, streak: 1, lastNumber: 1 });
    countRound(3, 'missed');
    expect($playerRecord.get()).toEqual({ played: 2, found: 1, streak: 2, lastNumber: 3 });
    countRound(6, 'found');
    expect($playerRecord.get().streak).toBe(1);
    openRound(7);
    expect($playerRecord.get().played).toBe(3);
  });

  it('still plays with storage blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    openRound(1);
    addGuess(1, PARIS);
    expect($guesses.get()).toEqual([PARIS]);
  });
});
