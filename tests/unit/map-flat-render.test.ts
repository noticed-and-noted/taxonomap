// @vitest-environment jsdom
/** The share image's hidden map and preview options, and the locate button. */
import type { Map as MlMap, MapOptions, StyleSpecification } from 'maplibre-gl';
import { createFlatRenderer, RENDER_TIMEOUT_MS, RenderTimeoutError, type MapConstructor } from '~/lib/map/flatRender';
import { createLocateControl } from '~/lib/map/locateControl';
import { centreKeeping, previewMapOptions, recordCentre, withOverlayOf, withPlaceNames } from '~/lib/map/sharePreview';
import { spreadFillColor } from '~/lib/map/style';
import { EMPTY, HOVER_LAYER } from '~/lib/map/style';

const frames = vi.hoisted(() => ({ show: vi.fn(), hold: vi.fn(), destroy: vi.fn(), loads: 0 }));

vi.mock('~/lib/map/frameLayers', () => ({
  createFrameLayers: () => ({
    show: frames.show,
    hold: frames.hold,
    destroy: frames.destroy,
    isLoading: () => frames.loads-- > 0,
    gridLevel: () => 3,
  }),
}));

const FRAME = { kind: 'spread', cells: EMPTY } as const;

/** A map that the image follows: 400 px wide at zoom 2, centred on 10, 20. */
const framing = {
  getStyle: () => ({
    version: 8,
    sources: {},
    layers: [{ id: HOVER_LAYER }, { id: 'land' }],
    projection: { type: 'mercator' },
  }),
  getCenter: () => ({ lng: 10, lat: 20 }),
  getZoom: () => 2,
  getContainer: () => ({ clientWidth: 400, clientHeight: 200 }),
} as unknown as MlMap;

/** A stand-in MapLibre Map class that records the hidden maps it makes, idle on every repaint unless `isEager` is off. */
function hiddenMaps(isEager = true) {
  type Mock = ReturnType<typeof vi.fn>;
  const made: { options: MapOptions; jumpTo: Mock; remove: Mock; triggerRepaint: Mock }[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 600;
  class HiddenMap {
    handlers: (() => void)[] = [];
    once = (_event: string, handler: () => void) => this.handlers.push(handler);
    triggerRepaint = vi.fn(() => isEager && this.handlers.splice(0).forEach((handler) => handler()));
    jumpTo = vi.fn();
    setPixelRatio = vi.fn();
    remove = vi.fn();
    getCanvas = () => canvas;
    constructor(public options: MapOptions) {
      made.push(this);
    }
  }
  return { MapClass: HiddenMap as unknown as MapConstructor, made };
}

beforeEach(() => {
  frames.show.mockClear();
  frames.loads = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('createFlatRenderer', () => {
  it("draws the preview's framing in a hidden map 540 px wide, its pixel ratio making up the image's size", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    const { MapClass, made } = hiddenMaps();
    const copy = await createFlatRenderer(MapClass, framing, 5).render({ width: 1080, height: 1350 }, FRAME);
    expect(frames.hold).toHaveBeenCalledWith(5);
    expect(made).toHaveLength(1);
    const { options } = made[0]!;
    expect((options.style as { projection: unknown }).projection).toEqual({ type: 'mercator' });
    // The hex under the pointer isn't outlined in the image.
    expect((options.style as { layers: unknown }).layers).toEqual([{ id: 'land' }]);
    expect(options).toMatchObject({ center: { lng: 10, lat: 20 }, pixelRatio: 2, interactive: false });
    expect(options.zoom).toBeCloseTo(2 + Math.log2(540 / 400));
    const { width, height } = (options.container as HTMLElement).style;
    expect([width, height]).toEqual(['540px', '675px']);
    expect(frames.show).toHaveBeenCalledWith(FRAME);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect([copy.width, copy.height]).toEqual([1200, 600]);
  });

  it("reuses its hidden map for each frame, waiting for each frame's own data", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { MapClass, made } = hiddenMaps();
    const renderer = createFlatRenderer(MapClass, framing);
    expect(renderer.gridLevel()).toBe(0);
    await renderer.render({ width: 400, height: 200 }, FRAME);
    expect(renderer.gridLevel()).toBe(3);
    frames.loads = 1;
    await renderer.render({ width: 400, height: 200 }, FRAME);
    expect(made).toHaveLength(1);
    expect(made[0]!.jumpTo).toHaveBeenCalledWith({ center: { lng: 10, lat: 20 }, zoom: 2 + Math.log2(540 / 400) });
    expect(made[0]!.triggerRepaint).toHaveBeenCalledTimes(3);
    renderer.remove();
    expect(frames.destroy).toHaveBeenCalled();
    expect(made[0]!.remove).toHaveBeenCalled();
    expect(document.body.children).toHaveLength(0);
  });

  it('gives up on a map that never finishes drawing, and frees nothing it never made', async () => {
    vi.useFakeTimers();
    const { MapClass } = hiddenMaps(false);
    const renderer = createFlatRenderer(MapClass, framing);
    const render = renderer.render({ width: 400, height: 200 }, FRAME);
    vi.advanceTimersByTime(RENDER_TIMEOUT_MS);
    await expect(render).rejects.toBeInstanceOf(RenderTimeoutError);
    expect(() => createFlatRenderer(MapClass, framing).remove()).not.toThrow();
  });
});

describe('previewMapOptions', () => {
  const page = {
    ...framing,
    getStyle: () => ({ version: 8, sources: {}, layers: [], projection: { type: 'globe' } }),
    getContainer: () => ({ clientWidth: 1000, clientHeight: 500 }),
  } as unknown as MlMap;
  const container = { clientWidth: 500, clientHeight: 400 } as HTMLElement;

  it("copies the page's map flat, covering what it shows across its narrower side, and never tilts", () => {
    const options = previewMapOptions(page, container, null);
    expect((options.style as { projection: unknown }).projection).toEqual({ type: 'mercator' });
    expect(options).toMatchObject({ container, center: { lng: 10, lat: 20 }, dragRotate: false, maxPitch: 0 });
    expect(options.zoom).toBeCloseTo(2 + Math.log2(0.8));
  });

  it("centres on Near me's pin", () => {
    expect(previewMapOptions(page, container, { lng: -2.6, lat: 51.5 }).center).toEqual({ lng: -2.6, lat: 51.5 });
  });
});

describe('withOverlayOf', () => {
  it("keeps the preview's own data and how it is drawn on another basemap's flat style", () => {
    const shown = {
      version: 8,
      sources: { roads: { type: 'vector' }, occ: { type: 'geojson', data: 'cells' } },
      layers: [
        { id: 'roads', type: 'line', source: 'roads' },
        { id: 'occ-fill', type: 'fill', source: 'occ', paint: { 'fill-opacity': 0.4 } },
      ],
    } as unknown as StyleSpecification;
    const satellite = {
      version: 8,
      projection: { type: 'globe' },
      sources: { base: { type: 'raster' }, occ: { type: 'geojson', data: 'none' } },
      layers: [
        { id: 'base', type: 'raster', source: 'base' },
        { id: 'occ-fill', type: 'fill', source: 'occ', paint: { 'fill-opacity': 0.8 } },
      ],
    } as unknown as StyleSpecification;
    expect(withOverlayOf(shown, satellite, 'dark')).toEqual({
      version: 8,
      projection: { type: 'mercator' },
      sources: { base: satellite.sources['base'], occ: shown.sources['occ'] },
      layers: [satellite.layers[0], shown.layers[1]],
    });
  });
});

describe('withPlaceNames', () => {
  const style = {
    version: 8,
    sources: {},
    layers: [
      { id: 'roads', type: 'line', source: 'roads' },
      { id: 'place-names', type: 'symbol', source: 'roads', layout: { 'text-field': '{name}' } },
    ],
  } as unknown as StyleSpecification;

  it('hides only the labels, keeping their layout', () => {
    const [roads, names] = withPlaceNames(style, false).layers;
    expect(roads).toBe(style.layers[0]);
    expect(names).toMatchObject({ layout: { 'text-field': '{name}', visibility: 'none' } });
  });

  it('shows them again', () => {
    const hidden = withPlaceNames(style, false);
    expect(withPlaceNames(hidden, true).layers[1]).toMatchObject({ layout: { visibility: 'visible' } });
  });
});

describe('withOverlayOf in another theme', () => {
  it("takes the theme's colours, but keeps zoom ranges, filters and the spread's opacity", () => {
    const layer = (id: string, source: string, paint: object, rest = {}) => ({
      id,
      type: 'line',
      source,
      paint,
      ...rest,
    });
    const styleOf = (...layers: object[]) => ({ version: 8, sources: {}, layers }) as unknown as StyleSpecification;
    const shown = styleOf(
      layer('spread-fill', 'spread', { 'fill-color': 'dark', 'fill-opacity': 0.4 }),
      layer('selected-line', 'selected', { 'line-color': 'amber' }, { minzoom: 3 }),
    );
    const light = styleOf(
      layer('spread-fill', 'spread', { 'fill-color': 'dark', 'fill-opacity': 0.8 }),
      layer('selected-line', 'selected', { 'line-color': 'rust' }),
    );
    expect(withOverlayOf(shown, light, 'light').layers).toEqual([
      layer('spread-fill', 'spread', { 'fill-color': spreadFillColor('light'), 'fill-opacity': 0.4 }),
      layer('selected-line', 'selected', { 'line-color': 'rust' }, { minzoom: 3 }),
    ]);
  });
});

describe('createLocateControl', () => {
  it('reads the location once per press and hands it on, saying why when it cannot', () => {
    const geolocation = { getCurrentPosition: vi.fn() };
    Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
    const onFound = vi.fn();
    const onSettled = vi.fn();
    const control = createLocateControl(onFound, onSettled);
    const container = control.onAdd({} as MlMap) as HTMLElement;
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Go to my location');
    button.click();
    button.click();
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    const [found, failed] = geolocation.getCurrentPosition.mock.calls[0]!;
    found({ coords: { longitude: -0.128, latitude: 51.507 } });
    expect(onFound).toHaveBeenCalledWith(-0.128, 51.507);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    failed({ code: 1, PERMISSION_DENIED: 1 });
    expect(button.title).toBe('Location is turned off for this site. Allow it in your browser’s settings.');
    expect(onSettled.mock.calls).toEqual([
      [null],
      ['Location is turned off for this site. Allow it in your browser’s settings.'],
    ]);
    control.onRemove({} as MlMap);
    expect(container.isConnected).toBe(false);
  });
});

describe('createLocateControl without a location to read', () => {
  it('says so when the browser has no geolocation, and when a read fails for another reason', () => {
    const control = createLocateControl(vi.fn());
    const button = (control.onAdd({} as MlMap) as HTMLElement).querySelector('button')!;
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    delete (navigator as { geolocation?: unknown }).geolocation;
    button.click();
    expect(button.title).toBe('Your location isn’t available right now.');

    const geolocation = { getCurrentPosition: vi.fn() };
    Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
    button.click();
    geolocation.getCurrentPosition.mock.calls[0]![1]({ code: 2, PERMISSION_DENIED: 1 });
    expect(button.title).toBe('Your location isn’t available right now.');
  });
});

describe('recordCentre', () => {
  it('holds a record on its point, else the middle of its area, and nothing when it has no place', () => {
    expect(recordCentre({ point: { type: 'Point', coordinates: [2, 48] }, area: null })).toEqual([2, 48]);
    const square: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 40],
          [1, 40],
          [1, 41],
          [0, 41],
          [0, 40],
        ],
      ],
    };
    expect(recordCentre({ point: null, area: square })).toEqual([0.5, 40.5]);
    const parts: GeoJSON.MultiPolygon = { type: 'MultiPolygon', coordinates: [square.coordinates] };
    expect(recordCentre({ point: null, area: parts })).toEqual([0.5, 40.5]);
    expect(recordCentre(null)).toBeNull();
  });
});

describe('centreKeeping', () => {
  const RANGE = { left: -100, right: 50, top: -80, bottom: 80 };

  it('leaves the centre be while the place is in range', () => {
    expect(centreKeeping([2, 48], 9, [2.01, 48], RANGE)).toEqual([2.01, 48]);
  });

  it('moves the centre just far enough to bring the place back to the edge of the range', () => {
    // The place 100 px of a world 512 * 2^4 px wide right of the middle, where only 50 px are allowed.
    const step = (100 / (512 * 16)) * 360;
    const [lng, lat] = centreKeeping([2, 48], 4, [2 - step, 48], RANGE);
    expect(lng).toBeCloseTo(2 - step / 2, 9);
    expect(lat).toBeCloseTo(48, 9);
    expect(centreKeeping([2, 48], 4, [2, 60], RANGE)[1]).toBeLessThan(60);
  });

  it('keeps the copy of the place nearest the middle, across the date line', () => {
    const [lng] = centreKeeping([179.9, 0], 2, [-179.9, 0], RANGE);
    expect(lng).toBeCloseTo(-179.9, 9);
  });
});
