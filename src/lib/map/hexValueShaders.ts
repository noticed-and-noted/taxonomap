/** The shaders of the layer that draws hexes from a table of values (hexValueLayer.ts). */

/** The places of two of `HEX_MEASURES` (hexValueLayer.ts), as the shaders know them. */
const SPECIES = 0;
const RECORDS = 2;
/** How much of its own colour a hex outside what is selected keeps, over the page's. */
const FAINT = 0.4;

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
uniform int measure;
uniform float gap;
uniform vec2 screen;
flat out vec4 value;
// 0 at the hex's centre, 1 at its edge.
out float reach;

const float SIZES[${STEP_SIZES.length}] = float[](${STEP_SIZES.map((size) => size.toFixed(2)).join()});

vec2 pixelsBetween(vec4 from, vec4 to) {
  return (to.xy / to.w - from.xy / from.w) * screen * 0.5;
}

void main() {
  value = texelFetch(table, ivec2(int(hex) % ${TABLE_WIDTH}, int(hex) / ${TABLE_WIDTH}), 0);
  float size = measure == ${SPECIES} ? SIZES[int(value.y)] : 1.0;
  reach = 0.0;
  if (value.z <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  gl_Position = projectTile(place.zw);
  if (place.xy == place.zw) return;
  vec4 edge = projectTile(place.xy);
  // The gap is as wide on screen however big the hexes, but never takes over half of a small one.
  size *= 1.0 - min(gap / max(length(pixelsBetween(gl_Position, edge)), 1.0), 0.5);
  vec4 corner = mix(gl_Position, edge, size);
  reach = 1.0 + 1.0 / max(length(pixelsBetween(gl_Position, corner)), 1.0);
  gl_Position = mix(gl_Position, corner, reach);
}`;
}

/** Colours a hex by its bin, fading its edge over the pixel it crosses. */
export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
flat in vec4 value;
in float reach;
uniform int measure;
uniform vec3 colours[7];
uniform float bins[6];
uniform vec3 bare;
uniform vec3 backdrop;
uniform float opacity;
out vec4 shade;

void main() {
  float shown = value[measure];
  bool isBare = measure != ${RECORDS} && value.y < 0.5;
  int bin = 0;
  for (int index = 0; index < 6; index++) if (shown >= bins[index]) bin = index + 1;
  float alpha = opacity * (isBare ? 0.45 : 1.0);
  float reachPerPixel = length(vec2(dFdx(reach), dFdy(reach)));
  // On an edge two hexes share, each covers just enough for both together to look as solid as either's middle.
  float sharedCover = 1.0 / (1.0 + sqrt(1.0 - alpha));
  alpha *= clamp((1.0 - reach) / reachPerPixel + sharedCover, 0.0, 1.0);
  vec3 colour = isBare ? bare : colours[bin];
  if (value.w > 0.5) colour = mix(backdrop, colour, ${FAINT});
  shade = vec4(colour * alpha, alpha);
}`;
