/**
 * A MapLibre layer that outlines a few hexes anywhere on the globe. MapLibre's own lines are cut at 85° north and
 * south, where its tiles end, and these meet the edges hexValueLayer.ts draws exactly.
 */
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';
import { createPrograms, drawInEachWorld, resetDrawing } from './hexPrograms';
import type { Rgb } from './hexValueLayer';

const FLOAT_BYTES = 4;
const CORNER_NUMBERS = 6;
const CORNERS_PER_SIDE = 6;
/** Two triangles over a side: which end each corner is at, and which edge of the line. */
const SIDE_CORNERS = [
  [0, -1],
  [1, -1],
  [0, 1],
  [0, 1],
  [1, -1],
  [1, 1],
] as const;

/** A hex to outline. */
export interface HexOutline {
  /** Its corners in Mercator units, in order. */
  corners: readonly (readonly [number, number])[];
  colour: Rgb;
  /** In CSS pixels. */
  width: number;
}

/** The layer, and how to change it. */
export interface HexOutlineLayer extends CustomLayerInterface {
  /** What to outline from now on, the last on top. */
  setOutlines: (outlines: readonly HexOutline[]) => void;
}

/** Widens each side to a band on screen, long enough at both ends to fill the corner where two sides of a hexagon meet. */
const vertexShader = (prelude: string, define: string) => `#version 300 es
${prelude}
${define}
layout(location = 0) in vec4 side;
layout(location = 1) in vec2 corner;
uniform vec2 screen;
uniform float width;
// Pixels from the middle of the line.
out float across;

// The tangent of half the angle a hexagon turns through at a corner.
const float CORNER_REACH = 0.577;

void main() {
  vec4 start = projectTile(side.xy);
  vec4 end = projectTile(side.zw);
  vec2 along = normalize((end.xy / end.w - start.xy / start.w) * screen);
  // A pixel more, for the fragment shader to smooth the edge in.
  float reach = width * 0.5 + 1.0;
  across = corner.y * reach;
  vec2 pixels = vec2(-along.y, along.x) * across + along * (corner.x * 2.0 - 1.0) * reach * CORNER_REACH;
  gl_Position = corner.x < 0.5 ? start : end;
  gl_Position.xy += pixels * 2.0 / screen * gl_Position.w;
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in float across;
uniform float width;
uniform vec3 colour;
out vec4 shade;

void main() {
  float alpha = clamp(width * 0.5 + 0.5 - abs(across), 0.0, 1.0);
  shade = vec4(colour * alpha, alpha);
}`;

const programFor = createPrograms({ vertex: vertexShader, fragment: FRAGMENT_SHADER });

/** Every side of the outlines as two triangles, each corner holding the side's two ends and its place on the band. */
function bandsOf(outlines: readonly HexOutline[]): Float32Array {
  return Float32Array.from(
    outlines.flatMap(({ corners }) =>
      corners.flatMap((start, place) => {
        const end = corners[(place + 1) % corners.length]!;
        return SIDE_CORNERS.flatMap((corner) => [...start, ...end, ...corner]);
      }),
    ),
  );
}

/** What the layer holds on the graphics card. */
interface OutlineBuffers {
  vertices: WebGLVertexArrayObject;
  bands: WebGLBuffer;
}

function createBuffers(gl: WebGL2RenderingContext): OutlineBuffers {
  const vertices = gl.createVertexArray();
  const bands = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, bands);
  const stride = CORNER_NUMBERS * FLOAT_BYTES;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 4 * FLOAT_BYTES);
  gl.bindVertexArray(null);
  return { vertices, bands };
}

function sendBands(gl: WebGL2RenderingContext, { bands }: OutlineBuffers, outlines: readonly HexOutline[]): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, bands);
  gl.bufferData(gl.ARRAY_BUFFER, bandsOf(outlines), gl.DYNAMIC_DRAW);
}

/** Draws each outline in its own colour and width. */
function drawOutlines(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  outlines: readonly HexOutline[],
  pixelRatio: number,
): void {
  let first = 0;
  for (const { corners, colour, width } of outlines) {
    gl.uniform3fv(gl.getUniformLocation(program, 'colour'), colour);
    gl.uniform1f(gl.getUniformLocation(program, 'width'), width * pixelRatio);
    const count = corners.length * CORNERS_PER_SIDE;
    gl.drawArrays(gl.TRIANGLES, first, count);
    first += count;
  }
}

/**
 * Creates the layer, which draws nothing until it is given outlines.
 * @param id The layer's id in the style.
 */
export function createHexOutlineLayer(id: string): HexOutlineLayer {
  let context: { map: MlMap; gl: WebGL2RenderingContext; buffers: OutlineBuffers } | undefined;
  let outlines: readonly HexOutline[] = [];

  return {
    id,
    type: 'custom',
    renderingMode: '2d',
    onAdd(map, anyGl) {
      const gl = anyGl as WebGL2RenderingContext;
      context = { map, gl, buffers: createBuffers(gl) };
      sendBands(gl, context.buffers, outlines);
    },
    onRemove() {
      context?.gl.deleteVertexArray(context.buffers.vertices);
      context?.gl.deleteBuffer(context.buffers.bands);
      context = undefined;
    },
    render(_gl, input) {
      if (!context || !outlines.length) return;
      const { map, gl, buffers } = context;
      const program = programFor(gl, input);
      resetDrawing(gl);
      gl.bindVertexArray(buffers.vertices);
      drawInEachWorld({ map, gl, program }, input, () => drawOutlines(gl, program, outlines, map.getPixelRatio()));
      gl.bindVertexArray(null);
    },
    setOutlines(next) {
      outlines = next;
      if (!context) return;
      sendBands(context.gl, context.buffers, next);
      context.map.triggerRepaint();
    },
  };
}
