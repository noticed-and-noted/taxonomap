/** The layer that draws hexes from a table of values, against a stand-in for WebGL. */
import type { CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import { createHexValueLayer, parseHexColour, type HexLook } from '~/lib/map/hexValueLayer';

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
  isCoverage: true,
};

/** Constants read as their own names; functions are counted, and answer like WebGL's when it works. */
function fakeGl(doesCompile = true) {
  const calls: Record<string, unknown[][]> = {};
  const answers: Record<string, unknown> = { getShaderParameter: doesCompile, getShaderInfoLog: 'line 1' };
  const gl = new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (/^[A-Z0-9_]+$/.test(name)) return name;
        return (...args: unknown[]) => {
          (calls[name] ??= []).push(args);
          return answers[name] ?? { name };
        };
      },
    },
  );
  return { gl: gl as WebGL2RenderingContext, calls };
}

const input = (variantName: string) =>
  ({
    shaderData: { variantName, vertexShaderPrelude: '// prelude', define: '#define GLOBE' },
    defaultProjectionData: { tileMercatorCoords: [0, 0, 1, 1], clippingPlane: [0, 0, 0, 0] },
  }) as unknown as CustomRenderMethodInput;

function addLayer(doesCompile = true) {
  const { gl, calls } = fakeGl(doesCompile);
  const map = { triggerRepaint: vi.fn() };
  const layer = createHexValueLayer('hexes', SHAPES);
  const add = () => layer.onAdd!(map as unknown as MlMap, gl);
  return { add, calls, gl, layer, map };
}

it('parses a hex colour', () => {
  expect(parseHexColour('#ff0033')).toEqual([1, 0, 0.2]);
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
    expect(map.triggerRepaint).toHaveBeenCalledTimes(2);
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
    layer.onRemove!(map as unknown as MlMap, gl);
    expect(calls['deleteBuffer']).toBeUndefined();
    add();
    layer.onRemove!(map as unknown as MlMap, gl);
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
