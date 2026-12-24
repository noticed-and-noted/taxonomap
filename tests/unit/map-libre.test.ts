// @vitest-environment jsdom
/** Loading MapLibre for a map, and telling whether this browser can draw one. */
import { answerHexTile, HEX_PROTOCOL } from '~/lib/map/hexSource';
import { hasWebgl2, loadMapLibre } from '~/lib/map/mapLibre';

const maplibre = vi.hoisted(() => ({ setWorkerUrl: vi.fn(), addProtocol: vi.fn() }));
vi.mock('maplibre-gl', () => maplibre);
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?url', () => ({ default: '/worker.mjs' }));

afterEach(() => vi.restoreAllMocks());

it('points MapLibre at the bundled worker and answers the hexes’ tiles', async () => {
  await loadMapLibre();
  expect(maplibre.setWorkerUrl).toHaveBeenCalledWith('/worker.mjs');
  expect(maplibre.addProtocol).toHaveBeenCalledWith(HEX_PROTOCOL, answerHexTile);
});

it('needs WebGL2', () => {
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  expect(hasWebgl2()).toBe(false);
  getContext.mockReturnValue({} as never);
  expect(hasWebgl2()).toBe(true);
});
