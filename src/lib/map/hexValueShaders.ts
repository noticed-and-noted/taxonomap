/** The shaders of the layer that draws hexes from a table of values (hexValueLayer.ts). */
import { FIRM_DEPTH, THIN_DEPTH } from '~/lib/richness/view';

/** Hexes in each row of the table's texture. */
export const TABLE_WIDTH = 1024;

/** How much of their space hexes fill: too few records to judge, a thin estimate and one that reads low. */
const BARE_SIZE = '0.35';
const THIN_SIZE = '0.55';
const LOW_SIZE = '0.78';

/**
 * Places each corner between its hex's centre and edge, by how firm the hex's estimate is.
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
uniform bool isCoverage;
flat out vec4 value;

float sizeOf(vec4 hexValue) {
  if (hexValue.x < 0.0) return ${BARE_SIZE};
  if (hexValue.z < ${THIN_DEPTH.toFixed(1)}) return ${THIN_SIZE};
  return hexValue.z < ${FIRM_DEPTH.toFixed(1)} ? ${LOW_SIZE} : 1.0;
}

void main() {
  value = texelFetch(table, ivec2(int(hex) % ${TABLE_WIDTH}, int(hex) / ${TABLE_WIDTH}), 0);
  float size = isCoverage ? 1.0 : sizeOf(value);
  bool hasRecords = value.w > 0.0;
  gl_Position = hasRecords ? projectTile(mix(place.zw, place.xy, size)) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
}

/** Colours a hex by its bin. */
export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
flat in vec4 value;
uniform bool isCoverage;
uniform vec3 colours[7];
uniform float bins[6];
uniform vec3 bare;
uniform float opacity;
out vec4 shade;

void main() {
  float shown = isCoverage ? value.y : value.x;
  bool isBare = shown < 0.0;
  int bin = 0;
  for (int index = 0; index < 6; index++) if (shown >= bins[index]) bin = index + 1;
  float alpha = isBare ? opacity * 0.45 : opacity;
  shade = vec4((isBare ? bare : colours[bin]) * alpha, alpha);
}`;
