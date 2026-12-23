/** The globe seen from straight above, worked out without asking MapLibre. */
import type { Map as MlMap } from 'maplibre-gl';
import { globeFillsFromZoom, globeView } from '~/lib/map/globeView';
import { viewOf } from '~/lib/map/screen';

const WIDTH = 1000;
const HEIGHT = 800;
/** MapLibre's default field of view. */
const FIELD_OF_VIEW = 36.87;

interface Camera {
  zoom?: number;
  centre?: [number, number];
  bearing?: number;
  pitch?: number;
  projection?: string;
}

/** A stand-in map with a camera, and MapLibre's project and unproject answering for a flat map of 10 px a degree. */
function mapAt({ zoom = 2, centre = [0, 0], bearing = 0, pitch = 0, projection = 'globe' }: Camera = {}) {
  return {
    getProjection: () => ({ type: projection }),
    getZoom: () => zoom,
    getCenter: () => ({ lng: centre[0], lat: centre[1] }),
    getBearing: () => bearing,
    getPitch: () => pitch,
    getCanvas: () => ({ clientWidth: WIDTH, clientHeight: HEIGHT }),
    getVerticalFieldOfView: () => FIELD_OF_VIEW,
    project: ([lng, lat]: [number, number] | ({ lng: number; lat: number } & [number, number])) => ({
      x: WIDTH / 2 + lng * 10,
      y: HEIGHT / 2 - lat * 10,
    }),
    unproject: ([pixelX, pixelY]: [number, number]) =>
      Object.assign([(pixelX - WIDTH / 2) / 10, (HEIGHT / 2 - pixelY) / 10], {
        lng: (pixelX - WIDTH / 2) / 10,
        lat: (HEIGHT / 2 - pixelY) / 10,
      }),
  } as unknown as MlMap;
}

describe('globeView', () => {
  it('puts the centre in the middle of the canvas, wherever the map is centred', () => {
    for (const centre of [
      [0, 0],
      [100, 60],
      [-179, -84],
    ] as [number, number][]) {
      const [lng, lat] = globeView(mapAt({ centre }))!.placeAt(WIDTH / 2, HEIGHT / 2)!;
      expect(lng).toBeCloseTo(centre[0]);
      expect(lat).toBeCloseTo(centre[1]);
    }
  });

  it('finds places right of and above the middle to the east and north', () => {
    const view = globeView(mapAt({ centre: [10, 20], zoom: 4 }))!;
    const [east] = view.placeAt(WIDTH / 2 + 50, HEIGHT / 2)!;
    const [, north] = view.placeAt(WIDTH / 2, HEIGHT / 2 - 50)!;
    expect(east).toBeGreaterThan(10);
    expect(north).toBeGreaterThan(20);
  });

  it('gives no place for a pixel off a globe smaller than the canvas', () => {
    const view = globeView(mapAt({ zoom: 1 }))!;
    expect(view.placeAt(0, 0)).toBeNull();
    expect(view.placeAt(WIDTH / 2, HEIGHT / 2)).not.toBeNull();
  });

  it('agrees with itself: places it finds under pixels are on screen', () => {
    const view = globeView(mapAt({ centre: [170, 75], zoom: 3 }))!;
    for (const pixel of [100, 400, 700]) expect(view.isOnScreen(view.placeAt(pixel, pixel)!)).toBe(true);
  });

  it('leaves out the far side, and near places past the canvas edges', () => {
    const view = globeView(mapAt({ zoom: 5 }))!;
    expect(view.isOnScreen([0, 0])).toBe(true);
    expect(view.isOnScreen([180, 0])).toBe(false);
    expect(view.isOnScreen([20, 0])).toBe(false);
    expect(view.isOnScreen([0, 20])).toBe(false);
  });

  it('leaves a flat, turned, tilted or flattening map to MapLibre', () => {
    for (const camera of [{ projection: 'mercator' }, { bearing: 5 }, { pitch: 5 }, { zoom: 11.5 }])
      expect(globeView(mapAt(camera))).toBeNull();
    const view = viewOf(mapAt({ projection: 'mercator' }));
    expect(view.isOnScreen([1, 1])).toBe(true);
    expect(view.placeAt(WIDTH / 2, HEIGHT / 2)).toEqual([0, 0]);
  });
});

describe('globeFillsFromZoom', () => {
  it('is the zoom where the canvas corners first fall on a globe centred on the equator', () => {
    const fillsFrom = globeFillsFromZoom(mapAt());
    const cornerAt = (zoom: number) => globeView(mapAt({ zoom }))!.placeAt(0, 0);
    expect(cornerAt(fillsFrom - 0.01)).toBeNull();
    expect(cornerAt(fillsFrom + 0.01)).not.toBeNull();
  });
});
