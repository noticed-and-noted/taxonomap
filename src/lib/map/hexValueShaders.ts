/** The shaders of the layer that draws hexes from a table of values (hexValueLayer.ts). */

/** Hexes in each row of the table's texture. */
export const TABLE_WIDTH = 1024;

/**
 * How much of their space hexes coloured by species fill, by step on the recording scale (`RECORDING_STEPS`), so a
 * place that few have looked at never reads as poor in species.
 */
export const STEP_SIZES = [0.35, 0.5, 0.65, 0.82, 1] as const;

/**
 * Places each corner between its hex's centre and edge, by how well recorded the hex is, then a pixel further out, to
 * leave room for the fragment shader to smooth the edge. Corners shrink on screen, as near a pole the way between two
 * places in Mercator units is no straight line.
 * @param prelude MapLibre's projection code, with `projectTile`.
 * @param define MapLibre's switches for the projection in use.
 */
export function vertexShader(prelude: string, define: string): string {
  return `#version 300 es
${prelude}
${define}
layout(location = 0) in vec4 place;
layout(location = 1) in uint hex;
uniform highp sampler2D table;
uniform bool isByStep;
uniform vec2 screen;
flat out vec4 value;
// 0 at the hex's centre, 1 at its edge.
out float reach;

const float SIZES[${STEP_SIZES.length}] = float[](${STEP_SIZES.map((size) => size.toFixed(2)).join()});

void main() {
  value = texelFetch(table, ivec2(int(hex) % ${TABLE_WIDTH}, int(hex) / ${TABLE_WIDTH}), 0);
  float size = isByStep ? 1.0 : SIZES[int(value.y)];
  reach = 0.0;
  if (value.z <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  gl_Position = projectTile(place.zw);
  if (place.xy == place.zw) return;
  vec4 corner = mix(gl_Position, projectTile(place.xy), size);
  vec2 pixels = (corner.xy / corner.w - gl_Position.xy / gl_Position.w) * screen * 0.5;
  reach = 1.0 + 1.0 / max(length(pixels), 1.0);
  gl_Position = mix(gl_Position, corner, reach);
}`;
}

/** Colours a hex by its bin, fading its edge over the pixel it crosses. */
export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
flat in vec4 value;
in float reach;
uniform bool isByStep;
uniform vec3 colours[7];
uniform float bins[6];
uniform vec3 bare;
uniform float opacity;
out vec4 shade;

void main() {
  float shown = isByStep ? value.y : value.x;
  bool isBare = value.y < 0.5;
  int bin = 0;
  for (int index = 0; index < 6; index++) if (shown >= bins[index]) bin = index + 1;
  float alpha = isBare ? opacity * 0.45 : opacity;
  float reachPerPixel = length(vec2(dFdx(reach), dFdy(reach)));
  // On an edge two hexes share, each covers just enough for both together to look as solid as either's middle.
  float sharedCover = 1.0 / (1.0 + sqrt(1.0 - alpha));
  alpha *= clamp((1.0 - reach) / reachPerPixel + sharedCover, 0.0, 1.0);
  shade = vec4((isBare ? bare : colours[bin]) * alpha, alpha);
}`;
