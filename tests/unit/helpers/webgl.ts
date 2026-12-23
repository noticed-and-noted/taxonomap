/** Stand-ins for WebGL and for what MapLibre passes our own layers. */
import type { CustomRenderMethodInput } from 'maplibre-gl';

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

/** What MapLibre passes a custom layer to draw with. */
export const renderInput = (variantName: string) =>
  ({
    shaderData: { variantName, vertexShaderPrelude: '// prelude', define: '#define GLOBE' },
    defaultProjectionData: { tileMercatorCoords: [0, 0, 1, 1], clippingPlane: [0, 0, 0, 0] },
  }) as unknown as CustomRenderMethodInput;
