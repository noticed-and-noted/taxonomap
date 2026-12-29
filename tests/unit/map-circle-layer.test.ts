/** The layer that draws circles past the end of the flat map, against a stand-in for WebGL. */
import { createCircleLayer, type Circle } from '~/lib/map/circleLayer';
import { fakeGl, fakeLayerMap, renderInput } from './helpers/webgl';

const DOT: Circle = { lng: 90, lat: 88, radius: 2, colour: [1, 0, 0], opacity: 0.5 };
/** Two triangles, ten numbers a corner. */
const CORNER_COUNT = 6;
const CORNER_NUMBERS = 10;

function setUp(doesCompile = true) {
  const { gl, calls } = fakeGl(doesCompile);
  const map = fakeLayerMap();
  const layer = createCircleLayer('circles');
  return { calls, gl, layer, map, add: () => layer.onAdd!(map, gl), remove: () => layer.onRemove!(map, gl) };
}

/** The first corner of each circle last sent. */
function firstCorners(calls: Record<string, unknown[][]>): number[][] {
  const vertices = [...(calls['bufferData']!.at(-1)![1] as Float32Array)];
  const size = CORNER_COUNT * CORNER_NUMBERS;
  return Array.from({ length: vertices.length / size }, (_unused, index) =>
    vertices.slice(index * size, index * size + CORNER_NUMBERS),
  );
}

it('draws circles past the top of the flat map, and rings', () => {
  const { add, calls, gl, layer, map } = setUp();
  add();
  layer.setCircles([DOT, { ...DOT, hole: 1 }]);
  expect(map.triggerRepaint).toHaveBeenCalledOnce();
  layer.render(gl, renderInput('globe'));
  expect(calls['drawArrays']).toEqual([['TRIANGLES', 0, 2 * CORNER_COUNT]]);
  const [dot, ring] = firstCorners(calls);
  expect(dot![0]).toBeCloseTo(0.75);
  expect(dot![1]).toBeLessThan(0);
  expect(dot!.slice(4)).toEqual([2, 0, 1, 0, 0, 0.5]);
  expect(ring![5]).toBe(1);
});

it('places a circle at either pole itself', () => {
  const { add, calls, layer } = setUp();
  add();
  layer.setCircles([
    { ...DOT, lat: 90 },
    { ...DOT, lat: -90 },
  ]);
  const [north, south] = firstCorners(calls);
  expect(north![1]).toBeLessThan(-1);
  expect(south![1]).toBeGreaterThan(2);
  expect(Number.isFinite(north![1])).toBe(true);
});

it('draws nothing with no circles, or off the map', () => {
  const { add, remove, calls, gl, layer } = setUp();
  remove();
  layer.setCircles([DOT]);
  layer.render(gl, renderInput('globe'));
  add();
  layer.setCircles([]);
  layer.render(gl, renderInput('globe'));
  expect(calls['drawArrays']).toBeUndefined();
  remove();
  expect(calls['deleteBuffer']).toHaveLength(1);
});

it('says why a shader does not compile', () => {
  const { add, gl, layer } = setUp(false);
  add();
  layer.setCircles([DOT]);
  expect(() => layer.render(gl, renderInput('globe'))).toThrow('line 1');
});
