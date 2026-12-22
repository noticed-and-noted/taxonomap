/** Small shared helpers and stores: basemaps, env, country names, the ramp, the home site's pages, the lightbox. */
import { countryName } from '~/lib/format';
import { HOME_URL } from '~/lib/home';
import { binLabels, densityPeak, formatCount, nice, rampById, rampColors, RAMPS, thresholdsAt } from '~/lib/ramp';
import { APP_PAGES, HOME_SITE_PAGES } from '~/lib/site-pages';
import { $lightboxOpen } from '~/stores/lightbox';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('basemaps', () => {
  it('uses the keyless defaults', async () => {
    const { BASEMAPS, BASEMAP_IDS } = await import('~/lib/basemaps');
    expect(BASEMAP_IDS).toEqual(['plain', 'satellite']);
    expect(BASEMAPS.plain.source('dark')).toEqual({
      kind: 'vector',
      styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    });
    expect(BASEMAPS.plain.source('light')).toEqual({
      kind: 'vector',
      styleUrl: 'https://tiles.openfreemap.org/styles/positron',
    });
    expect(BASEMAPS.satellite.source('dark')).toMatchObject({
      kind: 'raster',
      maxzoom: 15,
      tiles: [expect.stringContaining('eox.at')],
    });
  });

  it('takes overrides from PUBLIC_BASEMAP_*', async () => {
    vi.stubEnv('PUBLIC_BASEMAP_PLAIN_DARK', 'https://dark.test');
    vi.stubEnv('PUBLIC_BASEMAP_PLAIN_LIGHT', 'https://light.test');
    vi.stubEnv('PUBLIC_BASEMAP_SATELLITE', 'https://sat.test/{z}/{x}/{y}');
    const { BASEMAPS } = await import('~/lib/basemaps');
    expect(BASEMAPS.plain.source('dark')).toMatchObject({ styleUrl: 'https://dark.test' });
    expect(BASEMAPS.plain.source('light')).toMatchObject({ styleUrl: 'https://light.test' });
    expect(BASEMAPS.satellite.source('light')).toMatchObject({ tiles: ['https://sat.test/{z}/{x}/{y}'] });
  });
});

describe('env', () => {
  it('merges process.env with Vite’s env', async () => {
    vi.stubEnv('SOME_TEST_VAR', 'x');
    const { env, isDev } = await import('~/lib/env');
    expect(env['SOME_TEST_VAR']).toBe('x');
    // Vitest runs Vite in dev mode.
    expect(isDev()).toBe(true);
  });
});

describe('countryName', () => {
  it('falls back to the code when the display name is missing', async () => {
    const spy = vi.spyOn(Intl, 'DisplayNames').mockImplementation(
      class {
        of = () => undefined;
      } as never,
    );
    const { countryName: fresh } = await import('~/lib/format');
    expect(fresh('gb')).toBe('gb');
    spy.mockRestore();
    expect(countryName('fr')).toBe('France');
  });
});

describe('ramp', () => {
  it('reads the colours from the --ramp-* tokens, defaulting each', () => {
    // A page whose stylesheet sets only the first token.
    vi.stubGlobal('document', { documentElement: {} });
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: (property: string) => (property === '--ramp-1' ? ' #123456 ' : ''),
    }));
    const colors = rampColors();
    expect(colors).toHaveLength(7);
    expect(colors[0]).toBe('#123456');
    expect(colors[1]).toBe(rampById('lichen-fern').colors[2]);
  });

  it('uses the default ramp’s colours without a document', () => {
    expect(rampColors()).toEqual(rampById('lichen-fern').colors.slice(1));
  });

  it('falls back to the first ramp for an unknown id', () => {
    expect(rampById('nope' as never)).toBe(RAMPS[0]);
  });

  it('scales thresholds by zoom and keeps them increasing', () => {
    expect(thresholdsAt(6)).toEqual([10, 100, 1_000, 10_000, 100_000, 1_000_000]);
    expect(thresholdsAt(5)).toEqual([50, 500, 5_000, 50_000, 500_000, 5_000_000]);
    expect(thresholdsAt(12)).toEqual([1, 10, 100, 1_000, 10_000, 100_000]);
    expect(nice(37)).toBe(50);
    expect(binLabels(6)).toEqual(['1', '10', '100', '1K', '10K', '100K', '1M']);
  });

  it('rounds up to the next power of ten and shortens billions', () => {
    expect(nice(8)).toBe(10);
    expect(formatCount(2e9)).toBe('2B');
    expect(formatCount(3e6)).toBe('3M');
    expect(binLabels(0).at(-1)).toBe('5B');
  });

  it('fits the bins to a busiest cell, a tenfold step apart where there is room', () => {
    expect(thresholdsAt(6, 1e8)).toEqual([100, 1e3, 1e4, 1e5, 1e6, 1e7]);
    expect(thresholdsAt(6, 1_000)).toEqual([2, 5, 20, 50, 100, 500]);
    // The same density in cells a quarter the size.
    expect(thresholdsAt(7, 4_000)).toEqual(thresholdsAt(6, 1_000));
  });

  it('keeps the bins rising however few records the busiest cell has', () => {
    expect(thresholdsAt(6, 1)).toEqual([2, 5, 10, 20, 50, 100]);
    expect(thresholdsAt(12, 0.001)).toEqual([2, 5, 10, 20, 50, 100]);
  });
});

describe('densityPeak', () => {
  it('rounds the busiest cell up to a power of ten, as a density', () => {
    expect(densityPeak([3, 420, 7], 6)).toBe(1_000);
    expect(densityPeak([420], 7)).toBe(4_000);
  });

  it('never drops below the peak known, and knows none without records', () => {
    expect(densityPeak([20], 6, 1_000)).toBe(1_000);
    expect(densityPeak([5_000], 6, 1_000)).toBe(10_000);
    expect(densityPeak([], 6, 1_000)).toBe(1_000);
    expect(densityPeak([0], 6)).toBeNull();
  });
});

it('names the home site without a trailing slash, so links can append a path', () => {
  expect(HOME_URL).toMatch(/^https:\/\/[^/]+$/);
});

it('links this app’s pages from its root and the others on the main site', () => {
  expect(APP_PAGES.every((page) => page.href.startsWith('/'))).toBe(true);
  expect(HOME_SITE_PAGES.every((page) => page.href.startsWith(`${HOME_URL}/`))).toBe(true);
});

it('starts with no lightbox open, so the map draws', () => {
  expect($lightboxOpen.get()).toBe(false);
});
