/** The layer that draws hexes from a table of values, against a stand-in for WebGL. */
import { createHexValueLayer, parseHexColour, type HexLook } from '~/lib/map/hexValueLayer';
import { fakeGl, fakeLayerMap, renderInput as input, worldsDrawn } from './helpers/webgl';

const SHAPES = {
  corners: new Float32Array(12),
  owners: new Uint32Array(3),
  triangles: new Uint32Array([0, 1, 2]),
};
const LOOK: HexLook = {
  colours: [[0, 0, 0]],
  bins: [1],
  bare: [1, 1, 1],
  opacity: 0.5,
  measure: 'step',
};

function addLayer(doesCompile = true, map = fakeLayerMap()) {
  const { gl, calls } = fakeGl(doesCompile);
  const layer = createHexValueLayer('hexes', SHAPES);
  const add = () => layer.onAdd!(map, gl);
  return { add, calls, gl, layer, map };
}

it('parses a hex colour', () => {
  expect(parseHexColour('#ff0033')).toEqual([1, 0, 0.2]);
  expect(parseHexColour('#f03')).toEqual([1, 0, 0.2]);
});

describe('hex value layer', () => {
  it('draws once it has values and a look', () => {
    const { add, calls, gl, layer, map } = addLayer();
    layer.render(gl, input('globe'));
    add();
    layer.setValues(new Float32Array(4));
    layer.render(gl, input('globe'));
    expect(calls['drawElements']).toBeUndefined();

    layer.setLook(LOOK);
    layer.render(gl, input('globe'));
    expect(calls['drawElements']).toEqual([['TRIANGLES', 3, 'UNSIGNED_INT', 0]]);
    expect(calls['uniform1i']).toContainEqual([expect.anything(), 1]);
    expect(worldsDrawn(calls)).toEqual([0]);
    expect(map.triggerRepaint).toHaveBeenCalledTimes(2);
  });

  it.each([
    { view: 'over the antimeridian', west: 150, east: 210, worlds: [0, 1] },
    { view: 'just short of it, where a hexagon can cross', west: -178, east: -100, worlds: [-1, 0] },
    { view: 'wider than the world', west: -300, east: 300, worlds: [-1, 0, 1] },
    { view: 'inside one world', west: -10, east: 10, worlds: [0] },
  ])('draws each copy of the world in view on the flat map: $view', ({ west, east, worlds }) => {
    const { add, calls, gl, layer } = addLayer(true, fakeLayerMap({ west, east }));
    add();
    layer.setValues(new Float32Array(4));
    layer.setLook(LOOK);
    layer.render(gl, input('mercator'));
    expect(worldsDrawn(calls)).toEqual(worlds);
    expect(calls['drawElements']).toHaveLength(worlds.length);
  });

  it('links one program per projection, and sends values it had before it was added', () => {
    const { add, calls, gl, layer } = addLayer();
    layer.setValues(new Float32Array(4));
    layer.setLook(LOOK);
    add();
    expect(calls['texImage2D']).toHaveLength(1);
    ['globe', 'globe', 'mercator'].forEach((variant) => layer.render(gl, input(variant)));
    expect(calls['linkProgram']).toHaveLength(2);
    const sources = calls['shaderSource']!.map(([, source]) => source);
    expect(sources[0]).toContain('#define GLOBE');
  });

  it('frees what it held once it is taken off the map', () => {
    const { add, calls, gl, layer, map } = addLayer();
    layer.onRemove!(map, gl);
    expect(calls['deleteBuffer']).toBeUndefined();
    add();
    layer.onRemove!(map, gl);
    expect(calls['deleteBuffer']).toHaveLength(3);
    expect(calls['deleteTexture']).toHaveLength(1);
  });

  it('says what went wrong when a shader doesn’t compile', () => {
    const { add, gl, layer } = addLayer(false);
    add();
    layer.setValues(new Float32Array(4));
    layer.setLook(LOOK);
    expect(() => layer.render(gl, input('globe'))).toThrow('Hex shader: line 1');
  });
});
