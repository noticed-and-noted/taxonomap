/**
 * A MapLibre layer that draws circles anywhere on the globe. MapLibre's own are placed on its flat square map, which
 * ends at 85° north and south, so near the poles these are placed straight on the globe.
 */
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';
import { createPrograms, resetDrawing } from './hexPrograms';
import type { Rgb } from './hexValueLayer';

const FLOAT_BYTES = 4;
/** Numbers in each part of a vertex: the middle, which corner of the square around it, both radii, and the colour. */
const PARTS = [2, 2, 2, 4] as const;
const VERTEX_NUMBERS = PARTS.reduce((sum, count) => sum + count, 0);
/** Two triangles over the square around a circle. */
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const DEGREE = Math.PI / 180;
/** The pole is endlessly far up the flat map, so it is drawn this near instead: about 10 m away. */
const MOST_LATITUDE = 89.9999;

/** A circle, or a ring when it has a hole. Sizes are in CSS pixels. */
export interface Circle {
  lng: number;
  lat: number;
  radius: number;
  hole?: number;
  colour: Rgb;
  opacity: number;
}

/** The layer, and how to change it. */
export interface CircleLayer extends CustomLayerInterface {
  /** What to draw from now on, the last on top. */
  setCircles: (circles: readonly Circle[]) => void;
}

const vertexShader = (prelude: string, define: string) => `#version 300 es
${prelude}
${define}
layout(location = 0) in vec2 middle;
layout(location = 1) in vec2 corner;
layout(location = 2) in vec2 radii;
layout(location = 3) in vec4 tint;
uniform vec2 screen;
uniform float pixelRatio;
// Pixels from the middle, and the two edges.
out vec2 offset;
out vec2 edges;
out vec4 colour;

void main() {
  edges = radii * pixelRatio;
  // A pixel more, for the fragment shader to smooth the edge in.
  offset = corner * (edges.x + 1.0);
  colour = tint;
  gl_Position = projectTile(middle);
  gl_Position.xy += offset * 2.0 / screen * gl_Position.w;
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 offset;
in vec2 edges;
in vec4 colour;
out vec4 shade;

void main() {
  float reach = length(offset);
  float hole = edges.y > 0.0 ? clamp(reach - edges.y + 0.5, 0.0, 1.0) : 1.0;
  float alpha = colour.a * clamp(edges.x + 0.5 - reach, 0.0, 1.0) * hole;
  shade = vec4(colour.rgb * alpha, alpha);
}`;

const programFor = createPrograms({ vertex: vertexShader, fragment: FRAGMENT_SHADER });

/** A place in Mercator units, which past 85° run on beyond the map's square. */
function middleOf(lng: number, lat: number): [number, number] {
  const near = Math.max(-MOST_LATITUDE, Math.min(MOST_LATITUDE, lat));
  return [lng / 360 + 0.5, 0.5 - Math.asinh(Math.tan(near * DEGREE)) / (2 * Math.PI)];
}

function verticesOf(circles: readonly Circle[]): Float32Array {
  return Float32Array.from(
    circles.flatMap(({ lng, lat, radius, hole = 0, colour, opacity }) => {
      const middle = middleOf(lng, lat);
      return CORNERS.flatMap((corner) => [...middle, ...corner, radius, hole, ...colour, opacity]);
    }),
  );
}

/** What the layer holds on the graphics card. */
interface CircleBuffers {
  array: WebGLVertexArrayObject;
  vertices: WebGLBuffer;
}

function createBuffers(gl: WebGL2RenderingContext): CircleBuffers {
  const array = gl.createVertexArray();
  const vertices = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  let start = 0;
  PARTS.forEach((count, place) => {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, count, gl.FLOAT, false, VERTEX_NUMBERS * FLOAT_BYTES, start * FLOAT_BYTES);
    start += count;
  });
  gl.bindVertexArray(null);
  return { array, vertices };
}

function sendCircles(gl: WebGL2RenderingContext, { vertices }: CircleBuffers, circles: readonly Circle[]): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, verticesOf(circles), gl.DYNAMIC_DRAW);
}

/**
 * Creates the layer, which draws nothing until it is given circles.
 * @param id The layer's id in the style.
 */
export function createCircleLayer(id: string): CircleLayer {
  let context: { map: MlMap; gl: WebGL2RenderingContext; buffers: CircleBuffers } | undefined;
  let circles: readonly Circle[] = [];

  return {
    id,
    type: 'custom',
    renderingMode: '2d',
    onAdd(map, anyGl) {
      const gl = anyGl as WebGL2RenderingContext;
      context = { map, gl, buffers: createBuffers(gl) };
      sendCircles(gl, context.buffers, circles);
    },
    onRemove() {
      context?.gl.deleteVertexArray(context.buffers.array);
      context?.gl.deleteBuffer(context.buffers.vertices);
      context = undefined;
    },
    render(_gl, input) {
      if (!context || !circles.length) return;
      const { map, gl, buffers } = context;
      const program = programFor(gl, input);
      resetDrawing(gl);
      gl.uniform1f(gl.getUniformLocation(program, 'pixelRatio'), map.getPixelRatio());
      gl.bindVertexArray(buffers.array);
      gl.drawArrays(gl.TRIANGLES, 0, circles.length * CORNERS.length);
      gl.bindVertexArray(null);
    },
    setCircles(next) {
      circles = next;
      if (!context) return;
      sendCircles(context.gl, context.buffers, next);
      context.map.triggerRepaint();
    },
  };
}
