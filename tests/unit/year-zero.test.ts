/** Year Zero: the day's species, their hexagons, and the points. */
import { existsSync, readFileSync } from 'node:fs';
import { cellsUpTo, countUpTo, loadSpread, TILE_UNITS, unpackCells, type SpreadFile } from '~/lib/year-zero/cells';
import { gameNumber, ROUNDS_PER_DAY, roundsFor } from '~/lib/year-zero/daily';
import { spreadLink } from '~/lib/year-zero/links';
import { FIRST_GUESS_YEAR, LAST_YEAR, PUZZLES } from '~/lib/year-zero/puzzles';
import { gradeOf, missInWords, pointsFor, resultText, totalPoints } from '~/lib/year-zero/scoring';

const fileOf = (id: string) => `public/data/year-zero/${id}.json`;
const played = (guess: number, stopYear: number, usedClue = false) => ({ guess, stopYear, usedClue });

describe('the species', () => {
  it.each(PUZZLES)('$id has its file, and spreads enough to watch before any year it can stop on', (puzzle) => {
    expect(existsSync(fileOf(puzzle.id))).toBe(true);
    const cells = unpackCells(JSON.parse(readFileSync(fileOf(puzzle.id), 'utf8')) as SpreadFile);
    const [firstStop, lastStop] = puzzle.stops;
    const start = Math.min(...cells.map((cell) => cell.firstYear));
    expect(start).toBeGreaterThanOrEqual(puzzle.from);
    expect(firstStop - start).toBeGreaterThan(0);
    expect(lastStop).toBeGreaterThan(firstStop);
    expect(firstStop).toBeGreaterThanOrEqual(FIRST_GUESS_YEAR);
    expect(lastStop).toBeLessThan(LAST_YEAR);
    expect(countUpTo(cells, firstStop)).toBeGreaterThanOrEqual(8);
    expect(countUpTo(cells, lastStop)).toBeGreaterThan(countUpTo(cells, firstStop) * 1.5);
  });

  it('are each listed once, in whole days', () => {
    expect(new Set(PUZZLES.map((puzzle) => puzzle.id)).size).toBe(PUZZLES.length);
    expect(PUZZLES.length % ROUNDS_PER_DAY).toBe(0);
  });
});

describe('the daily deal', () => {
  it('counts games from the first day by the local calendar, and never below 1', () => {
    expect(gameNumber(new Date(2026, 11, 24, 0, 1))).toBe(1);
    expect(gameNumber(new Date(2026, 11, 24, 23, 59))).toBe(1);
    expect(gameNumber(new Date(2027, 0, 1, 12))).toBe(9);
    expect(gameNumber(new Date(2020, 0, 1))).toBe(1);
  });

  it('gives everyone the same rounds, stopped within the years allowed', () => {
    for (let game = 1; game <= 60; game++) {
      const rounds = roundsFor(game);
      expect(rounds).toEqual(roundsFor(game));
      expect(rounds).toHaveLength(ROUNDS_PER_DAY);
      for (const { puzzle, stopYear } of rounds) {
        expect(stopYear).toBeGreaterThanOrEqual(puzzle.stops[0]);
        expect(stopYear).toBeLessThanOrEqual(puzzle.stops[1]);
      }
    }
  });

  it('plays every species once before any comes round again, in another order', () => {
    const daysPerDeal = PUZZLES.length / ROUNDS_PER_DAY;
    const deal = (first: number) =>
      Array.from({ length: daysPerDeal }, (_unused, day) => roundsFor(first + day).map((round) => round.puzzle.id));
    expect(new Set(deal(1).flat()).size).toBe(PUZZLES.length);
    expect(new Set(deal(1 + daysPerDeal).flat()).size).toBe(PUZZLES.length);
    expect(deal(1 + daysPerDeal)).not.toEqual(deal(1));
  });
});

describe('the hexagons', () => {
  // The middle of the world at level 1 is the corner its four tiles share.
  const file: SpreadFile = { level: 1, years: { 2001: [TILE_UNITS, TILE_UNITS], 2003: [0, TILE_UNITS] } };

  it('are drawn round their centres', () => {
    const [middle, west] = unpackCells(file);
    expect(middle).toMatchObject({ id: '4096/4096', firstYear: 2001 });
    const ring = middle!.geometry.coordinates[0]!;
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]);
    expect(ring[0]![0]).toBeCloseTo(180 / 29 / 1.5);
    expect(ring[0]![1]).toBeCloseTo(0);
    expect(ring[1]![1]).toBeCloseTo(-ring[4]![1]!);
    expect(west!.geometry.coordinates[0]![0]![0]).toBeCloseTo(-180 + 180 / 29 / 1.5);
  });

  it('show up to a year, the new ones marked', () => {
    const cells = unpackCells(file);
    expect(cellsUpTo(cells, 2000).features).toEqual([]);
    expect(cellsUpTo(cells, 2001).features.map((cell) => cell.properties)).toEqual([{ id: '4096/4096', state: 'new' }]);
    expect(cellsUpTo(cells, 2003).features.map((cell) => cell.properties!['state'])).toEqual(['before', 'new']);
    expect(countUpTo(cells, 2002)).toBe(1);
  });

  it('load from the species’ file, or say they did not', async () => {
    const fetchFile = vi.fn(async (_url: string) => Response.json(file));
    vi.stubGlobal('fetch', fetchFile);
    await expect(loadSpread('red-kite')).resolves.toHaveLength(2);
    expect(fetchFile).toHaveBeenCalledWith('/data/year-zero/red-kite.json');
    fetchFile.mockResolvedValue(new Response('', { status: 404 }));
    await expect(loadSpread('nothing')).rejects.toThrow('404');
    vi.unstubAllGlobals();
  });
});

describe('scoring', () => {
  it('takes points for each year out and for the clue, down to nothing', () => {
    expect(pointsFor(played(1990, 1990))).toBe(100);
    expect(pointsFor(played(1987, 1990))).toBe(88);
    expect(pointsFor(played(1990, 1990, true))).toBe(80);
    expect(pointsFor(played(1900, 1990, true))).toBe(0);
    expect(totalPoints([played(1990, 1990), played(1987, 1990)])).toBe(188);
  });

  it('says how close a guess came and which way it missed', () => {
    expect(gradeOf(played(1990, 1990)).words).toBe('Spot on');
    expect(gradeOf(played(1993, 1990)).mark).toBe('🟩');
    expect(gradeOf(played(1900, 1990)).mark).toBe('🟥');
    expect(missInWords(played(1990, 1990))).toBe('');
    expect(missInWords(played(1989, 1990))).toBe('1 year too early');
    expect(missInWords(played(1995, 1990))).toBe('5 years too late');
  });

  it('makes a result that names no species or year', () => {
    const text = resultText(4, [played(1990, 1990), played(1984, 1990), played(1950, 1990)], 'https://example.org/');
    expect(text).toBe('Taxonomap Year Zero #4\n🎯🟨🟥 176/300\nhttps://example.org/');
  });
});

describe('the link to the map', () => {
  it('opens the species in Spread at its year, on a range Analyse allows', () => {
    const kite = PUZZLES.find((puzzle) => puzzle.id === 'red-kite')!;
    expect(spreadLink(kite, 2000)).toBe('/?analyse=1&ak=5229168&av=spread&ayr=1981-2010&ay=2000&view=-4.40,54.75,5.2');
    expect(spreadLink(kite, 2018)).toContain(`ayr=${LAST_YEAR - 29}-${LAST_YEAR}`);
  });
});
