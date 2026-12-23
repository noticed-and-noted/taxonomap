/** Stand-ins for WebGL and for what MapLibre passes our own layers. */
import type { CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';

/** Constants read as their own names; functions are counted, and answer like WebGL's when it works. */
export function fakeGl(doesCompile = true) {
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

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const PLACE_IN_MATRIX = 12;

/** What our layers ask of the map they are on: a globe, or flat between two longitudes. */
export function fakeLayerMap(flatView?: { west: number; east: number }) {
  const map = {
    triggerRepaint: vi.fn(),
    getPixelRatio: () => 2,
    getRenderWorldCopies: () => !!flatView,
    getBounds: () => ({ getWest: () => flatView!.west, getEast: () => flatView!.east }),
  };
  return map as unknown as MlMap & typeof map;
}

/** How many worlds east each draw was moved, from the matrices a layer sent (two are set before the first draw). */
export function worldsDrawn(calls: Record<string, unknown[][]>): number[] {
  return calls['uniformMatrix4fv']!.slice(2).map((call) => (call[2] as Float32Array)[PLACE_IN_MATRIX]!);
}

/** What MapLibre passes a custom layer to draw with. */
export const renderInput = (variantName: string) =>
  ({
    shaderData: { variantName, vertexShaderPrelude: '// prelude', define: '#define GLOBE' },
    defaultProjectionData: { mainMatrix: IDENTITY, tileMercatorCoords: [0, 0, 1, 1], clippingPlane: [0, 0, 0, 0] },
  }) as unknown as CustomRenderMethodInput;
