// @vitest-environment jsdom
/** The hexes' opacity setting: kept in range, remembered, and how it fades with zoom. */
import { occOpacity } from '~/lib/map/style';
import { memoryStorage } from './helpers/storage';

async function store() {
  vi.resetModules();
  return import('~/stores/hex-opacity');
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('hex opacity store', () => {
  it('starts at the default and remembers a change', async () => {
    const hexOpacity = await store();
    expect(hexOpacity.$hexOpacity.get()).toBe(hexOpacity.DEFAULT_HEX_OPACITY);
    hexOpacity.setHexOpacity(0.5);
    expect((await store()).$hexOpacity.get()).toBe(0.5);
    hexOpacity.setHexOpacity(hexOpacity.DEFAULT_HEX_OPACITY);
    expect(localStorage.getItem(hexOpacity.HEX_OPACITY_KEY)).toBeNull();
  });

  it('clamps values out of range and ignores an unreadable saved one', async () => {
    const hexOpacity = await store();
    hexOpacity.setHexOpacity(0);
    expect(hexOpacity.$hexOpacity.get()).toBe(hexOpacity.MIN_HEX_OPACITY);
    hexOpacity.setHexOpacity(3);
    expect(hexOpacity.$hexOpacity.get()).toBe(hexOpacity.MAX_HEX_OPACITY);
    localStorage.setItem(hexOpacity.HEX_OPACITY_KEY, 'lots');
    expect((await store()).$hexOpacity.get()).toBe(hexOpacity.DEFAULT_HEX_OPACITY);
  });
});

describe('occOpacity', () => {
  it('is the chosen strength zoomed out and a little fainter close in', () => {
    expect(occOpacity(0, 0.5)).toBe(0.5);
    expect(occOpacity(12, 0.5)).toBeCloseTo(0.425);
  });
});
