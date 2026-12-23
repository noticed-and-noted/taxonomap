// @vitest-environment jsdom
/** The map as a globe or flat: remembering the choice, drawing it, its button, and flights and places on the flat map. */
import type { Map as MlMap } from 'maplibre-gl';
import { applyMapShape, createShapeControl, projectionOf } from '~/lib/map/mapShape';
import { memoryStorage } from './helpers/storage';

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('map shape store', () => {
  async function store() {
    vi.resetModules();
    return import('~/stores/map-shape');
  }

  it('is a globe until flat is picked, and remembers it', async () => {
    const mapShape = await store();
    expect([mapShape.$mapShape.get(), mapShape.isMapFlat()]).toEqual(['globe', false]);
    mapShape.setMapShape('flat');
    const nextVisit = await store();
    expect([nextVisit.$mapShape.get(), nextVisit.isMapFlat()]).toEqual(['flat', true]);
  });
});

describe('applyMapShape', () => {
  const VIEW = { center: { lng: 10, lat: 20 }, zoom: 3 };

  /** A stand-in map drawn in a projection, or in none while its style has yet to say. */
  function mapDrawnAs(type?: string) {
    return {
      getProjection: () => type && { type },
      getCenter: () => VIEW.center,
      getZoom: () => VIEW.zoom,
      setRenderWorldCopies: vi.fn(),
      setProjection: vi.fn(),
      stop: vi.fn(),
      jumpTo: vi.fn(),
    };
  }

  it('flattens a globe where it is, repeating sideways, and tells what follows the map', () => {
    const map = mapDrawnAs('globe');
    applyMapShape(map as unknown as MlMap, 'flat');
    expect(map.setRenderWorldCopies).toHaveBeenCalledWith(true);
    expect(map.setProjection).toHaveBeenCalledWith({ type: 'mercator' });
    expect(map.jumpTo).toHaveBeenCalledWith(VIEW);
  });

  it('leaves a map already in the shape where it is', () => {
    const map = mapDrawnAs('globe');
    applyMapShape(map as unknown as MlMap, 'globe');
    expect(map.setRenderWorldCopies).toHaveBeenCalledWith(false);
    expect(map.setProjection).not.toHaveBeenCalled();
    expect(map.jumpTo).not.toHaveBeenCalled();
  });

  it('sets the shape on a style that names no projection', () => {
    const map = mapDrawnAs();
    applyMapShape(map as unknown as MlMap, 'globe');
    expect(map.setProjection).toHaveBeenCalledWith(projectionOf('globe'));
  });
});

describe('createShapeControl', () => {
  it('names the shape it switches to, and asks for it when pressed', () => {
    const onSwitch = vi.fn();
    const control = createShapeControl('globe', onSwitch);
    const container = control.onAdd({} as MlMap);
    document.body.append(container);
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Switch to flat map');
    button.click();
    control.show('flat');
    expect([button.title, button.dataset['shape']]).toEqual(['Switch to globe', 'flat']);
    button.click();
    expect(onSwitch.mock.calls).toEqual([['flat'], ['globe']]);
    control.onRemove({} as MlMap);
    expect(container.isConnected).toBe(false);
  });
});
