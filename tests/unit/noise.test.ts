/** What On Earth Was That?: packs, points, the pin's distance, the shared result and the noises themselves. */
import {
  answersFor,
  dailyPack,
  isDailyPack,
  NOISES,
  packNoises,
  parsePack,
  randomPack,
  ROUNDS,
} from '~/lib/noise/pack';
import { landingOf, loadRange } from '~/lib/noise/range';
import { BULLSEYE_KM, MAX_PIN_POINTS, MAX_SCORE, pinPoints, titleFor } from '~/lib/noise/score';
import { challengeUrl, describeRound, distanceText, parseScoreToBeat, shareText } from '~/lib/noise/share';
import { parseLicence } from '~/lib/gbif/licence';
import type { RoundResult } from '~/lib/noise/types';
import { $lastDaily } from '~/stores/noise';
import { stubNetwork } from './helpers/network';
import { hexAt, mvt } from './helpers/tiles';

afterEach(() => vi.unstubAllGlobals());

const slugs = (pack: string) => packNoises(pack).map(({ slug }) => slug);

describe('the noises', () => {
  it('are each a different animal under a licence the app may play', () => {
    expect(new Set(NOISES.map(({ slug }) => slug)).size).toBe(NOISES.length);
    expect(new Set(NOISES.map(({ taxonKey }) => taxonKey)).size).toBe(NOISES.length);
    for (const { recording } of NOISES) {
      expect(parseLicence(recording.licence)).toBe(recording.licence);
      expect(recording.url).toMatch(/^https:\/\/static\.inaturalist\.org\/sounds\/\d+\.\w+$/);
      expect(recording.observationUrl).toMatch(/^https:\/\/www\.inaturalist\.org\/observations\/\d+$/);
      if (recording.licence !== 'CC0') expect(recording.creator).toBeTruthy();
    }
  });

  it('never offer the same answer twice', () => {
    for (const noise of NOISES) expect(new Set(answersFor(noise, 'any')).size).toBe(4);
  });
});

describe('packs', () => {
  it('are the same for everybody with the code, and differ between codes', () => {
    expect(slugs('abc123')).toEqual(slugs('abc123'));
    expect(slugs('abc123')).not.toEqual(slugs('abc124'));
    expect(new Set(slugs('abc123')).size).toBe(ROUNDS);
  });

  it('repeat no daily noise until all have been heard', () => {
    // 2027-01-07 starts a cycle: its day number divides by the seven days a cycle lasts.
    const week = Array.from({ length: 7 }, (_unused, index) => slugs(`2027-01-${String(7 + index).padStart(2, '0')}`));
    expect(new Set(week.flat()).size).toBe(7 * ROUNDS);
  });

  it('are named by the viewer’s date, or at random', () => {
    expect(dailyPack(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
    expect(isDailyPack('2026-12-24')).toBe(true);
    expect(isDailyPack('2026-13-45')).toBe(false);
    expect(packNoises('2026-13-45')).toHaveLength(ROUNDS);
    expect(randomPack(() => 0)).toBe('000000');
    expect(randomPack()).toMatch(/^[a-z0-9]{6}$/);
  });

  it('come only from a well-formed link', () => {
    expect(parsePack('abc123')).toBe('abc123');
    expect(parsePack('<script>')).toBeNull();
    expect(parsePack(null)).toBeNull();
  });
});

describe('points', () => {
  it('fall as the pin lands further off', () => {
    expect(pinPoints(0)).toBe(MAX_PIN_POINTS);
    expect(pinPoints(BULLSEYE_KM)).toBe(MAX_PIN_POINTS);
    expect(pinPoints(1700)).toBe(184);
    expect(pinPoints(15_000)).toBe(0);
    expect(pinPoints(null)).toBe(0);
  });

  it('earn a title', () => {
    expect(titleFor(MAX_SCORE)).toBe('You are the animal');
    expect(titleFor(0)).toBe('Has never been outside');
  });
});

describe('the range', () => {
  it('leaves out stray records, and measures a pin to the nearest cell', async () => {
    const calls = stubNetwork(
      () =>
        new Response(
          mvt([
            { ring: hexAt(2048, 2048), total: 40 },
            { ring: hexAt(3000, 2048), total: 2 },
          ]),
        ),
    );
    const range = await loadRange(5219243, new AbortController().signal);
    expect(range).toHaveLength(1);
    expect(calls[0]!.searchParams.get('taxonKey')).toBe('5219243');
    const { distanceKm, nearest } = landingOf([10, 0], range);
    expect(distanceKm).toBeGreaterThan(1000);
    expect(distanceKm).toBeLessThan(1200);
    expect(nearest[0]).toBeCloseTo(0, 0);
  });

  it('keeps thin records when there are no others', async () => {
    stubNetwork(() => new Response(mvt([{ ring: hexAt(2048, 2048), total: 2 }])));
    expect(await loadRange(1)).toHaveLength(1);
  });

  it('fails when GBIF has nothing or doesn’t answer', async () => {
    stubNetwork(() => undefined);
    await expect(loadRange(1)).rejects.toThrow('No range to show');
    stubNetwork(() => new Response(mvt([])));
    await expect(loadRange(1)).rejects.toThrow('No range to show');
  });
});

describe('sharing', () => {
  const round = (isNamed: boolean, distanceKm: number | null): RoundResult => ({
    slug: 'fox',
    isNamed,
    distanceKm,
    points: 0,
  });
  const results = [round(true, 0), round(false, 900), round(true, 9000), round(false, null)];

  it('gives the score without naming an animal', () => {
    expect(shareText('2026-12-24', results, 1234)).toBe(
      'What On Earth Was That? 2026-12-24\n1,234 / 5,000 · Has never been outside\n👂🎯 🙉📍 👂🧭 🙉🕳️',
    );
    expect(shareText('abc123', results, 1234)).toMatch(/^What On Earth Was That\?\n/);
  });

  it('says how each round went in words', () => {
    expect(results.map(describeRound)).toEqual([
      'Named it, pin spot on',
      'Fooled, pin about 900 km off',
      'Named it, pin about 9,000 km off',
      'Fooled, no pin',
    ]);
    expect(distanceText(12_345)).toBe('about 12,300 km off');
  });

  it('links to the same pack with the score to beat', () => {
    const url = new URL(challengeUrl('https://app.taxonomap.com', 'abc123', 3870));
    expect(url.pathname).toBe('/what-on-earth/');
    expect(parsePack(url.searchParams.get('pack'))).toBe('abc123');
    expect(parseScoreToBeat(url.searchParams.get('beat'))).toBe(3870);
    for (const raw of [null, '', '5001', '-1', 'lots']) expect(parseScoreToBeat(raw)).toBeNull();
  });
});

it('has no daily game to remember while the page is built', () => {
  expect($lastDaily.get()).toBeNull();
});
