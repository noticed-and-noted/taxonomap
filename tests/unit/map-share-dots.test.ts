/** Dots on the share card's map: the page's own are replaced, and the dark theme gets a halo for the glow. */
import type { Map as MlMap } from 'maplibre-gl';
import { DOT_LAYER, DOT_SOURCE } from '~/lib/map/dotLayer';
import { dotTileZoom } from '~/lib/map/dotScale';
import { ROUNDED_SQUARE, showShareDots, type DotFrame } from '~/lib/map/shareDots';
import { SPREAD_LAYER } from '~/lib/map/style';

const mocks = vi.hoisted(() => ({ addDots: vi.fn() }));
vi.mock('~/lib/map/dotLayer', async (original) => ({ ...(await original<object>()), addDots: mocks.addDots }));

const frameIn = (theme: 'dark' | 'light') =>
  ({ kind: 'dots', set: { name: 'all', share: 1, tileZoom: 5, theme } }) as unknown as DotFrame;

function fakeMap(isStyleIn = true) {
  const layers = [{ id: 'copied', source: DOT_SOURCE }, { id: 'square', source: ROUNDED_SQUARE }, { id: 'land' }];
  return {
    getLayer: vi.fn((id: string) => (id === SPREAD_LAYER && isStyleIn ? {} : undefined)),
    getStyle: () => ({ layers }),
    getSource: (id: string) => ([DOT_SOURCE, ROUNDED_SQUARE].includes(id) ? {} : undefined),
    getZoom: () => 5,
    once: vi.fn(),
    addLayer: vi.fn(),
    removeLayer: vi.fn(),
    removeSource: vi.fn(),
  };
}

describe('dots to share', () => {
  beforeEach(() => mocks.addDots.mockClear());

  it("takes off the page's dots and marks, then draws its own under a halo", () => {
    const map = fakeMap();
    showShareDots(map as unknown as MlMap, frameIn('dark'));
    expect(map.removeLayer.mock.calls).toEqual([['copied'], ['square']]);
    expect(map.removeSource.mock.calls).toEqual([[DOT_SOURCE], [ROUNDED_SQUARE]]);
    expect(mocks.addDots).toHaveBeenCalledOnce();
    expect(map.addLayer).toHaveBeenCalledWith(expect.objectContaining({ type: 'circle' }), DOT_LAYER);
  });

  it('has no halo on paper', () => {
    const map = fakeMap();
    showShareDots(map as unknown as MlMap, frameIn('light'));
    expect(map.addLayer).not.toHaveBeenCalled();
  });

  it('waits for the style', () => {
    const map = fakeMap(false);
    showShareDots(map as unknown as MlMap, frameIn('dark'));
    expect(map.once).toHaveBeenCalledWith('style.load', expect.any(Function));
    expect(mocks.addDots).not.toHaveBeenCalled();
    map.getLayer.mockReturnValue({});
    (map.once.mock.lastCall![1] as () => void)();
    expect(mocks.addDots).toHaveBeenCalledOnce();
    const tileZoomNow = mocks.addDots.mock.lastCall![2] as () => number;
    expect(tileZoomNow()).toBe(dotTileZoom(5));
  });
});
