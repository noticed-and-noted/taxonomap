// @vitest-environment jsdom
/** The floating chrome over the map, where places land on the canvas, and the pin cursor. */
import type { Map as MlMap } from 'maplibre-gl';
import { busiestInView, coveredEdges, ringBox } from '~/lib/map/chrome';
import type { Hex, LngLat } from '~/lib/map/occGrid';
import { PIN_CURSOR } from '~/lib/map/pinCursors';
import { hasCellInView, isOnScreen, placeAt, pointOf, viewBounds } from '~/lib/map/screen';

const WIDTH = 1000;
const HEIGHT = 800;

/** A flat map: 1° is 10 px, centred on 0,0 in a 1000×800 box. */
function flatMap(centre = { lng: 0, lat: 0 }) {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, HEIGHT);
  const canvas = { clientWidth: WIDTH, clientHeight: HEIGHT };
  return {
    getContainer: () => container,
    getCanvas: () => canvas,
    getCenter: () => centre,
    project: (place: LngLat | { lng: number; lat: number }) => {
      const [lng, lat] = Array.isArray(place) ? place : [place.lng, place.lat];
      return { x: WIDTH / 2 + lng * 10, y: HEIGHT / 2 - lat * 10 };
    },
    unproject: ([pixelX, pixelY]: [number, number]) => ({
      lng: (pixelX - WIDTH / 2) / 10,
      lat: (HEIGHT / 2 - pixelY) / 10,
    }),
  } as unknown as MlMap;
}

/** A square cell centred on a place. */
function hexAt([lng, lat]: LngLat, total: number): Hex {
  const ring: LngLat[] = [
    [lng - 1, lat - 1],
    [lng + 1, lat - 1],
    [lng + 1, lat + 1],
    [lng - 1, lat + 1],
    [lng - 1, lat - 1],
  ];
  return {
    type: 'Feature',
    properties: { id: `${lng},${lat}`, level: 4, total, home: true },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

function addElement(className: string, rect: DOMRect, offsetHeight = 0) {
  const element = document.createElement('div');
  element.className = className;
  element.getBoundingClientRect = () => rect;
  Object.defineProperty(element, 'offsetHeight', { value: offsetHeight });
  document.body.append(element);
}

function stubMatchMedia(isWide: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: isWide }));
}

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.style.removeProperty('--panel-width');
  vi.unstubAllGlobals();
});

describe('coveredEdges', () => {
  it('covers nothing when no chrome is shown', () => {
    expect(coveredEdges(flatMap())).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });

  it('measures the header, the sheet and an open side panel', () => {
    addElement('app-header', new DOMRect(0, 0, WIDTH, 60));
    addElement('bottom-sheet', new DOMRect(0, 0, 0, 0), 600);
    addElement('side-panel', new DOMRect(600, 0, 400, HEIGHT));
    expect(coveredEdges(flatMap())).toEqual({ top: 60, bottom: 600, left: 0, right: 400 });
  });

  it('counts a fully open sheet as covering three quarters of the map at most', () => {
    addElement('bottom-sheet', new DOMRect(0, 0, 0, 0), HEIGHT);
    expect(coveredEdges(flatMap()).bottom).toBe(HEIGHT * 0.75);
  });

  it('measures the layers panel on the left', () => {
    addElement('layers-panel', new DOMRect(12, 72, 288, 500));
    expect(coveredEdges(flatMap()).left).toBe(300);
  });

  it('ignores a collapsed side panel', () => {
    addElement('side-panel collapsed', new DOMRect(600, 0, 400, HEIGHT));
    expect(coveredEdges(flatMap()).right).toBe(0);
  });
});

describe('busiestInView', () => {
  it('picks the busiest cell clear of the side panel on wide screens', () => {
    stubMatchMedia(true);
    document.documentElement.style.setProperty('--panel-width', '300px');
    const hexes = [hexAt([0, 0], 5), hexAt([-10, 0], 9), hexAt([30, 0], 99), hexAt([0, 2], 2)];
    expect(busiestInView(flatMap(), hexes)?.properties.total).toBe(9);
  });

  it('prefers a cell near the middle of the screen over a busier one further out', () => {
    stubMatchMedia(true);
    expect(busiestInView(flatMap(), [hexAt([-5, 5], 3), hexAt([-30, 0], 80)])?.properties.total).toBe(3);
  });

  it('falls back to the default panel width when the token is unset', () => {
    stubMatchMedia(true);
    expect(busiestInView(flatMap(), [hexAt([-5, 0], 3), hexAt([10, 0], 30)])?.properties.total).toBe(3);
  });

  it('keeps clear of the opening bottom sheet on narrow screens', () => {
    stubMatchMedia(false);
    const hexes = [hexAt([0, 20], 4), hexAt([0, -20], 50)];
    expect(busiestInView(flatMap(), hexes)?.properties.total).toBe(4);
  });

  it('skips cells facing away from the viewer', () => {
    stubMatchMedia(false);
    expect(busiestInView(flatMap({ lng: 120, lat: 0 }), [hexAt([0, 20], 4)])).toBeUndefined();
  });
});

describe('ringBox', () => {
  it('boxes a ring in viewport px', () => {
    const ring: LngLat[] = [
      [0, 0],
      [2, 0],
      [2, 1],
    ];
    expect(ringBox(flatMap(), ring)).toEqual({ left: 500, top: 390, width: 20, height: 10 });
  });

  it('keeps a ring on the far side of the flat map whole, and has none for an empty one', () => {
    const ring: LngLat[] = [
      [179, 0],
      [181, 0],
      [181, 1],
    ];
    expect(ringBox(flatMap(), ring).width).toBe(20);
    expect(ringBox(flatMap(), []).width).toBe(-Infinity);
  });
});

describe('screen', () => {
  it('finds the place under a pixel, or null off the globe', () => {
    expect(placeAt(flatMap(), 510, 400)).toEqual([1, 0]);
    const offGlobe = Object.assign({}, flatMap(), { unproject: () => ({ lng: 90, lat: 0 }) }) as MlMap;
    expect(placeAt(offGlobe, 0, 0)).toBeNull();
  });

  it('finds a place across the antimeridian from the flat map’s centre by its nearest copy', () => {
    const nearDateLine = Object.assign({}, flatMap(), { getCenter: () => ({ lng: 175, lat: 0 }) }) as MlMap;
    expect(pointOf(nearDateLine, [-170, 0]).x).toBe(WIDTH / 2 + 1900);
    expect(pointOf(nearDateLine, [160, 0]).x).toBe(WIDTH / 2 + 1600);
  });

  it('says whether a place is on the canvas and on the near side', () => {
    const map = flatMap();
    expect(isOnScreen(map, [0, 0])).toBe(true);
    expect(isOnScreen(map, [-60, 0])).toBe(false);
    expect(isOnScreen(map, [0, -50])).toBe(false);
    expect(isOnScreen(map, [60, 0])).toBe(false);
    expect(isOnScreen(map, [0, 50])).toBe(false);
    const farSide = Object.assign({}, map, { unproject: () => ({ lng: 1, lat: 0 }) }) as MlMap;
    expect(isOnScreen(farSide, [0, 0])).toBe(false);
    const wrongLat = Object.assign({}, map, { unproject: () => ({ lng: 0, lat: 3 }) }) as MlMap;
    expect(isOnScreen(wrongLat, [0, 0])).toBe(false);
  });

  it('takes the view’s extent from the canvas edges, clamped to the Mercator latitudes', () => {
    const at = (zoom: number, map = flatMap()) => Object.assign({}, map, { getZoom: () => zoom }) as MlMap;
    expect(viewBounds(at(4))).toEqual([-50, -40, 50, 40]);
    const tall = Object.assign({}, flatMap(), {
      unproject: ([pixelX, pixelY]: [number, number]) => ({ lng: pixelX / 10, lat: 100 - pixelY / 2 }),
    }) as MlMap;
    expect(viewBounds(at(4, tall))).toEqual([0, -85, 100, 85]);
  });

  it('leaves out the edges that panels cover', () => {
    const map = Object.assign({}, flatMap(), { getZoom: () => 4 }) as MlMap;
    expect(viewBounds(map, { top: 100, right: 200, bottom: 0, left: 300 })).toEqual([-20, -40, 30, 30]);
  });

  it('takes the whole world at low zoom or before the canvas has a size', () => {
    const world = [-180, -85, 180, 85];
    expect(viewBounds(Object.assign({}, flatMap(), { getZoom: () => 1 }) as MlMap)).toEqual(world);
    const unsized = Object.assign({}, flatMap(), {
      getZoom: () => 4,
      getCanvas: () => ({ clientWidth: 0, clientHeight: 0 }),
    }) as MlMap;
    expect(viewBounds(unsized)).toEqual(world);
  });

  describe('hasCellInView', () => {
    const polygon = (ring: LngLat[]) => ({ geometry: { type: 'Polygon', coordinates: [ring] } });
    function withCells(rendered: unknown[], sourced: unknown[], map = flatMap()) {
      return Object.assign({}, map, {
        queryRenderedFeatures: () => rendered,
        getLayer: () => ({ source: 'occ', sourceLayer: 'hexes' }),
        // A vector source answers only for the layer asked about.
        querySourceFeatures: (_source: string, options?: { sourceLayer?: string }) =>
          options?.sourceLayer === 'hexes' ? sourced : [],
      }) as MlMap;
    }
    const globe = Object.assign({}, flatMap(), {
      unproject: ([pixelX, pixelY]: [number, number]) =>
        pixelX === 0 && pixelY === 0 ? { lng: 90, lat: 0 } : flatMap().unproject([pixelX, pixelY]),
    }) as MlMap;

    it('asks for every cell in view only when a few points find none', () => {
      const queryAt = (isAnswering: (geometry: unknown) => boolean) =>
        vi.fn((geometry: unknown) => (isAnswering(geometry) ? [{}] : []));
      const mapWith = (queryRenderedFeatures: unknown) =>
        Object.assign({}, withCells([], []), { queryRenderedFeatures }) as MlMap;
      const full = queryAt(Array.isArray);
      expect(hasCellInView(mapWith(full), 'occ-fill')).toBe(true);
      expect(full).toHaveBeenCalledExactlyOnceWith([WIDTH / 2, HEIGHT / 2], { layers: ['occ-fill'] });
      const sparse = queryAt((geometry) => !Array.isArray(geometry));
      expect(hasCellInView(mapWith(sparse), 'occ-fill')).toBe(true);
      expect(sparse).toHaveBeenLastCalledWith({ layers: ['occ-fill'] });
    });

    it('looks through a source without layers of its own, as Spread’s has none', () => {
      const querySourceFeatures = vi.fn(() => [polygon([[0, 0]])]);
      const spread = Object.assign({}, withCells([], []), {
        getLayer: () => ({ source: 'spread' }),
        querySourceFeatures,
      }) as unknown as MlMap;
      expect(hasCellInView(spread, 'spread-fill')).toBe(true);
      expect(querySourceFeatures).toHaveBeenCalledWith('spread', undefined);
    });

    it('trusts a rendered cell', () => {
      expect(hasCellInView(withCells([{}], []), 'occ-fill')).toBe(true);
    });

    it('looks for a cell corner on screen when the map fills the canvas and nothing rendered', () => {
      expect(hasCellInView(withCells([], [polygon([[0, 0]])]), 'occ-fill')).toBe(true);
      expect(hasCellInView(withCells([], [polygon([[170, 0]])]), 'occ-fill')).toBe(false);
    });

    it('looks for a cell corner on screen when the globe leaves canvas uncovered', () => {
      expect(hasCellInView(withCells([], [polygon([[0, 0]])], globe), 'occ-fill')).toBe(true);
      expect(hasCellInView(withCells([], [polygon([[170, 0]])], globe), 'occ-fill')).toBe(false);
      expect(
        hasCellInView(withCells([], [{ geometry: { type: 'Point', coordinates: [0, 0] } }], globe), 'occ-fill'),
      ).toBe(false);
    });
  });
});

describe('PIN_CURSOR', () => {
  it('is an SVG cursor pointing from its stem tip with a crosshair fallback', () => {
    expect(PIN_CURSOR).toMatch(/^url\("data:image\/svg\+xml,%3Csvg.*"\) 11 29, crosshair$/);
  });
});
