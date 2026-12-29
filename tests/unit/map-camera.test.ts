// @vitest-environment jsdom
/** Camera flights: to a point clear of the chrome, fitting a box, and keeping a box's size at another centre. */
import type { Map as MlMap } from 'maplibre-gl';
import { centreLatPlacing, easeClear, easeToPoint, flyMap, flyToBounds } from '~/lib/map/camera';
import { zoomDrop } from '~/lib/map/occGrid';

const motion = vi.hoisted(() => ({ isReduced: false }));
vi.mock('~/stores/reading', () => ({ prefersReducedMotion: () => motion.isReduced }));
const shape = vi.hoisted(() => ({ isFlat: false }));
vi.mock('~/stores/map-shape', () => ({ isMapFlat: () => shape.isFlat }));

const WIDTH = 1000;
const HEIGHT = 800;
const BOX = [-10, 40, 10, 60] as const;

/** A stand-in map whose camera calls are spies; `camera` is what cameraForBounds answers. */
function fakeMap(camera?: { center?: [number, number] | { lng: number; lat: number }; zoom?: number }) {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, HEIGHT);
  return {
    getContainer: () => container,
    getZoom: () => 3,
    getMinZoom: () => 1,
    flyTo: vi.fn(),
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
    cameraForBounds: vi.fn(() => camera),
  };
}

const asMap = (map: ReturnType<typeof fakeMap>) => map as unknown as MlMap;

/** Puts the floating header over the top 60 px of the map. */
function showHeader() {
  const header = document.createElement('div');
  header.className = 'app-header';
  header.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, 60);
  document.body.append(header);
}

afterEach(() => {
  document.body.replaceChildren();
  motion.isReduced = false;
  shape.isFlat = false;
});

it('eases a place clear of the panels, or jumps there', () => {
  const map = fakeMap();
  easeClear(asMap(map), [2, 48], [30, -10]);
  expect(map.easeTo).toHaveBeenLastCalledWith({ center: [2, 48], offset: [30, -10], duration: 600 });
  motion.isReduced = true;
  easeClear(asMap(map), [2, 48], [30, -10]);
  expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0 }));
});

describe('easeToPoint', () => {
  it('glides at the zoom the map is at, the point below the centre clear of the header, so a pinned tip stays open', () => {
    showHeader();
    const map = fakeMap();
    easeToPoint(asMap(map), 2, 48);
    expect(map.easeTo).toHaveBeenCalledWith({
      center: [2, centreLatPlacing(48, 30, 3)],
      duration: 600,
      essential: false,
    });
  });

  it('jumps without a glide for someone who prefers reduced motion', () => {
    showHeader();
    motion.isReduced = true;
    const map = fakeMap();
    easeToPoint(asMap(map), 2, 48);
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it('zooms in just enough when the globe is too small to reach the clear part', () => {
    const sheet = document.createElement('div');
    sheet.className = 'app-header';
    sheet.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, 700);
    document.body.append(sheet);
    const map = fakeMap();
    map.getZoom = () => 1;
    easeToPoint(asMap(map), 2, 48);
    const { zoom } = map.easeTo.mock.calls[0]![0];
    expect(zoom).toBeGreaterThan(1);
  });
});

describe('centreLatPlacing', () => {
  /** A point's distance below the centre on the globe, drawn at the centre's scale as MapLibre does. */
  const drawnBelow = (lat: number, centreLat: number, zoom: number) => {
    const radius = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos((centreLat * Math.PI) / 180);
    return radius * Math.sin(((centreLat - lat) * Math.PI) / 180);
  };

  it.each([
    [-20, -175, 2.1],
    [48, 30, 3],
    [-67, -150, 2],
  ])('puts a point at %f° %f px below the centre at zoom %f', (lat, downPx, zoom) => {
    expect(drawnBelow(lat, centreLatPlacing(lat, downPx, zoom), zoom)).toBeCloseTo(downPx, 0);
  });
});

describe('flyMap', () => {
  it('flies to a point, offset clear of the header', () => {
    showHeader();
    const map = fakeMap();
    flyMap(asMap(map), { kind: 'point', lng: 2, lat: 48, zoom: 6 });
    expect(map.flyTo).toHaveBeenCalledWith({
      center: [2, 48],
      zoom: 6,
      offset: [0, 30],
      duration: 1400,
      essential: false,
    });
  });

  it('moves a point off centre by at most half the globe’s radius, so a wide panel never pushes it to the rim', () => {
    const panel = document.createElement('div');
    panel.className = 'side-panel';
    panel.getBoundingClientRect = () => new DOMRect(WIDTH - 500, 0, 500, HEIGHT);
    document.body.append(panel);
    const map = fakeMap();
    flyMap(asMap(map), { kind: 'point', lng: 2, lat: 48, zoom: 1 });
    const halfRadius = (512 * 2) / (2 * Math.PI) / 2;
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ offset: [-halfRadius, 0] }));
    flyMap(asMap(map), { kind: 'point', lng: 2, lat: 48, zoom: 6 });
    expect(map.flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ offset: [-250, 0] }));
  });

  it('jumps when the viewer asks for less motion', () => {
    motion.isReduced = true;
    const map = fakeMap();
    flyMap(asMap(map), { kind: 'point', lng: 2, lat: 48, zoom: 6 });
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it('fits a box with padding past the chrome, at most zoom 9 unless asked', () => {
    showHeader();
    const map = fakeMap();
    flyMap(asMap(map), { kind: 'bounds', bbox: BOX });
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [-10, 40],
        [10, 60],
      ],
      { padding: { top: 120, bottom: 60, left: 60, right: 60 }, maxZoom: 9, duration: 1200 },
    );
    motion.isReduced = true;
    flyToBounds(asMap(map), { kind: 'bounds', bbox: BOX, maxZoom: 5 });
    expect(map.fitBounds).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ maxZoom: 5, duration: 0 }),
    );
  });
});

describe('flyToBounds with a centre', () => {
  it('flies to the centre at the zoom that fits the box, scaled for the centre’s latitude', () => {
    const map = fakeMap({ center: { lng: 0, lat: 50 }, zoom: 4 });
    flyToBounds(asMap(map), { kind: 'bounds', bbox: BOX, centre: [2, 10] });
    const zoom = 4 + zoomDrop(50) - zoomDrop(10);
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [2, 10], zoom }));
  });

  it('reads a centre given as a pair, and never flies below the least zoom', () => {
    const map = fakeMap({ center: [0, 0], zoom: 1 });
    flyToBounds(asMap(map), { kind: 'bounds', bbox: BOX, centre: [0, 80] });
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [0, 80], zoom: 1 }));
  });

  it('flies to the centre at the current zoom when the box has no camera', () => {
    for (const camera of [undefined, { center: [0, 0] as [number, number] }]) {
      const map = fakeMap(camera);
      flyToBounds(asMap(map), { kind: 'bounds', bbox: BOX, centre: [2, 10] });
      expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [2, 10], zoom: 3 }));
    }
  });
});

describe('on the flat map', () => {
  /** The stand-in map with 10 px to a degree, centred on 0,0. */
  const flatMap = (camera?: Parameters<typeof fakeMap>[0]) => ({
    ...fakeMap(camera),
    getZoom: () => 1,
    getCenter: () => ({ lng: 0, lat: 0 }),
    project: ([lng, lat]: [number, number]) => ({ x: lng * 10, y: -lat * 10 }),
    unproject: ([pixelX, pixelY]: [number, number]) => ({ lng: pixelX / 10, lat: -pixelY / 10 }),
  });

  beforeEach(() => (shape.isFlat = true));

  it('glides to a point clear of the header at any zoom, with no globe to outgrow', () => {
    showHeader();
    const map = flatMap();
    easeToPoint(asMap(map), 2, 48);
    expect(map.easeTo).toHaveBeenCalledWith({ center: [2, 51], duration: 600, essential: false });
  });

  it('flies to a point the full way clear of the chrome', () => {
    const panel = document.createElement('div');
    panel.className = 'side-panel';
    panel.getBoundingClientRect = () => new DOMRect(WIDTH - 500, 0, 500, HEIGHT);
    document.body.append(panel);
    const map = flatMap();
    flyMap(asMap(map), { kind: 'point', lng: 2, lat: 48, zoom: 1 });
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ offset: [-250, 0] }));
  });

  it('keeps the zoom that fits a box, wherever it is centred', () => {
    const map = flatMap({ center: [0, 50], zoom: 4 });
    flyToBounds(asMap(map), { kind: 'bounds', bbox: BOX, centre: [2, 10] });
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 4 }));
  });
});
