/** The layer that outlines hexes, against a stand-in for WebGL. */
import type { Map as MlMap } from 'maplibre-gl';
import { createHexOutlineLayer, type HexOutline } from '~/lib/map/hexOutlineLayer';
import { fakeGl, renderInput } from './helpers/webgl';

const TRIANGLE: HexOutline = {
  corners: [
    [0.5, -0.2],
    [0.6, -0.2],
    [0.5, -0.1],
  ],
  colour: [1, 0, 0],
  width: 3,
};
const PIXEL_RATIO = 2;
/** Three sides, two triangles each. */
const CORNER_COUNT = 18;

function setUp() {
  const { gl, calls } = fakeGl();
  const map = { triggerRepaint: vi.fn(), getPixelRatio: () => PIXEL_RATIO };
  const layer = createHexOutlineLayer('outlines');
  const add = () => layer.onAdd!(map as unknown as MlMap, gl);
  const remove = () => layer.onRemove!(map as unknown as MlMap, gl);
  return { add, remove, calls, gl, layer, map };
}

it('draws each outline in its own colour and width, one after another', () => {
  const { add, calls, gl, layer, map } = setUp();
  add();
  layer.setOutlines([TRIANGLE, { ...TRIANGLE, colour: [0, 1, 0] }]);
  expect(map.triggerRepaint).toHaveBeenCalledOnce();
  layer.render(gl, renderInput('globe'));
  expect(calls['drawArrays']).toEqual([
    ['TRIANGLES', 0, CORNER_COUNT],
    ['TRIANGLES', CORNER_COUNT, CORNER_COUNT],
  ]);
  expect(calls['uniform1f']).toContainEqual([expect.anything(), TRIANGLE.width * PIXEL_RATIO]);
  expect(calls['uniform3fv']!.map(([, colour]) => colour)).toEqual([
    [1, 0, 0],
    [0, 1, 0],
  ]);
  const bands = calls['bufferData']!.at(-1)![1] as Float32Array;
  // The last side runs back to the first corner.
  const lastSide = [0.5, -0.1, 0.5, -0.2].map(Math.fround);
  expect([...bands.slice(-6, -2)]).toEqual(lastSide);
});

it('draws nothing with no outlines, or off the map', () => {
  const { add, remove, calls, gl, layer } = setUp();
  remove();
  layer.setOutlines([TRIANGLE]);
  layer.render(gl, renderInput('globe'));
  add();
  layer.setOutlines([]);
  layer.render(gl, renderInput('globe'));
  expect(calls['drawArrays']).toBeUndefined();
  remove();
  expect(calls['deleteBuffer']).toHaveLength(1);
});
