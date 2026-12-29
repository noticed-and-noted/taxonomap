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

/** What our layers ask of the map they are on. */
export function fakeLayerMap() {
  const map = { triggerRepaint: vi.fn(), getPixelRatio: () => 2 };
  return map as unknown as MlMap & typeof map;
}

/** What MapLibre passes a custom layer to draw with. */
export const renderInput = (variantName: string) =>
  ({
    shaderData: { variantName, vertexShaderPrelude: '// prelude', define: '#define GLOBE' },
    defaultProjectionData: { mainMatrix: IDENTITY, tileMercatorCoords: [0, 0, 1, 1], clippingPlane: [0, 0, 0, 0] },
  }) as unknown as CustomRenderMethodInput;
