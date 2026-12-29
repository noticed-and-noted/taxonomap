/**
 * A MapLibre layer that draws hexes from shapes sent to the graphics card once and a small table of values sent on
 * each change, so a new filter recolours tens of thousands of hexes without rebuilding them.
 */
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';
import type { HexShapes } from '~/lib/richness/hexShapes';
import { createPrograms, drawInEachWorld, resetDrawing } from './hexPrograms';
import { FRAGMENT_SHADER, TABLE_WIDTH, vertexShader } from './hexValueShaders';

const VALUES = 4;
const CORNER_BYTES = 16;
const OWNER_BYTES = 4;

const programFor = createPrograms({ vertex: vertexShader, fragment: FRAGMENT_SHADER });

/** A colour's red, green and blue, each 0 to 1. */
export type Rgb = [number, number, number];

/** What the hexes are coloured by, in the order of the numbers each one has. */
export const HEX_MEASURES = ['species', 'step', 'records'] as const;
export type HexMeasure = (typeof HEX_MEASURES)[number];

/** How the hexes look: the ramp, where each colour after the first starts, and which value they show. */
export interface HexLook {
  colours: Rgb[];
  bins: number[];
  /** Hexes with too few records to judge. */
  bare: Rgb;
  /** What hexes drawn faintly fade into; black when left out. */
  backdrop?: Rgb;
  opacity: number;
  measure: HexMeasure;
  /** How far each hex's corners are drawn in, in px, to show the map between hexes; not at all when left out. */
  gap?: number;
}

/** The layer, and how to change it. */
export interface HexValueLayer extends CustomLayerInterface {
  /** Four numbers for each hex: likely species, step (`RECORDING_STEPS`), records, and 1 to draw it faintly. */
  setValues: (values: Float32Array) => void;
  setLook: (look: HexLook) => void;
}

/** A `#rrggbb` colour as numbers, or a `#rgb` one: the build shortens the tokens it can. */
export function parseHexColour(colour: string): Rgb {
  const whole = colour.length === '#rgb'.length ? colour.replace(/[^#]/g, '$&$&') : colour;
  const channel = (at: number) => parseInt(whole.slice(at, at + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

function sendBuffer(gl: WebGL2RenderingContext, target: number, data: Float32Array | Uint32Array): WebGLBuffer {
  const buffer = gl.createBuffer();
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}

/** Sends the shapes once. */
function sendShapes(
  gl: WebGL2RenderingContext,
  { corners, owners, triangles }: HexShapes,
): Pick<HexBuffers, 'vertices' | 'shapes'> {
  const vertices = gl.createVertexArray();
  gl.bindVertexArray(vertices);
  const shapes = [sendBuffer(gl, gl.ARRAY_BUFFER, corners)];
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, VALUES, gl.FLOAT, false, CORNER_BYTES, 0);
  shapes.push(sendBuffer(gl, gl.ARRAY_BUFFER, owners));
  gl.enableVertexAttribArray(1);
  gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, OWNER_BYTES, 0);
  shapes.push(sendBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, triangles));
  gl.bindVertexArray(null);
  return { vertices, shapes };
}

/** Sends the values as a texture the vertex shader looks hexes up in. */
function sendTable(gl: WebGL2RenderingContext, table: WebGLTexture, values: Float32Array): void {
  const rows = Math.ceil(values.length / VALUES / TABLE_WIDTH);
  const padded = new Float32Array(rows * TABLE_WIDTH * VALUES);
  padded.set(values);
  gl.bindTexture(gl.TEXTURE_2D, table);
  // MapLibre may have left these set for its images.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TABLE_WIDTH, rows, 0, gl.RGBA, gl.FLOAT, padded);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}

function setLookUniforms(gl: WebGL2RenderingContext, program: WebGLProgram, look: HexLook, pixelRatio: number): void {
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform3fv(at('colours'), look.colours.flat());
  gl.uniform1fv(at('bins'), look.bins);
  gl.uniform3fv(at('bare'), look.bare);
  gl.uniform3fv(at('backdrop'), look.backdrop ?? [0, 0, 0]);
  gl.uniform1f(at('opacity'), look.opacity);
  gl.uniform1i(at('measure'), HEX_MEASURES.indexOf(look.measure));
  gl.uniform1f(at('gap'), (look.gap ?? 0) * pixelRatio);
  gl.uniform1i(at('table'), 0);
}

/** What the layer holds on the graphics card. */
interface HexBuffers {
  vertices: WebGLVertexArrayObject;
  shapes: WebGLBuffer[];
  table: WebGLTexture;
  /** How many corners the triangles take. */
  cornerCount: number;
}

/** Draws the hexes with a program whose uniforms are set. */
function drawHexes(gl: WebGL2RenderingContext, { vertices, table, cornerCount }: HexBuffers): void {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, table);
  resetDrawing(gl);
  gl.bindVertexArray(vertices);
  gl.drawElements(gl.TRIANGLES, cornerCount, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
}

/** Frees what a layer held. */
function freeBuffers(gl: WebGL2RenderingContext, { vertices, shapes, table }: HexBuffers): void {
  gl.deleteVertexArray(vertices);
  gl.deleteTexture(table);
  shapes.forEach((buffer) => gl.deleteBuffer(buffer));
}

/**
 * Creates the layer. It draws nothing until it has both values and a look.
 * @param id The layer's id in the style.
 */
export function createHexValueLayer(id: string, shapes: HexShapes): HexValueLayer {
  let context: { map: MlMap; gl: WebGL2RenderingContext; buffers: HexBuffers } | undefined;
  let values: Float32Array | undefined;
  let look: HexLook | undefined;

  return {
    id,
    type: 'custom',
    renderingMode: '2d',
    onAdd(map, anyGl) {
      const gl = anyGl as WebGL2RenderingContext;
      const cornerCount = shapes.triangles.length;
      const buffers = { ...sendShapes(gl, shapes), table: gl.createTexture(), cornerCount };
      context = { map, gl, buffers };
      if (values) sendTable(gl, buffers.table, values);
    },
    onRemove() {
      if (context) freeBuffers(context.gl, context.buffers);
      context = undefined;
    },
    render(_gl, input) {
      if (!context || !values || !look) return;
      const { map, gl, buffers } = context;
      const program = programFor(gl, input);
      setLookUniforms(gl, program, look, map.getPixelRatio());
      drawInEachWorld({ map, gl, program }, input, () => drawHexes(gl, buffers));
    },
    setValues(next) {
      values = next;
      if (context) sendTable(context.gl, context.buffers.table, next);
      context?.map.triggerRepaint();
    },
    setLook(next) {
      look = next;
      context?.map.triggerRepaint();
    },
  };
}
