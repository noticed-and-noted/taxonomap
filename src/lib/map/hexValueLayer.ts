/**
 * A MapLibre layer that draws hexes from shapes sent to the graphics card once and a small table of values sent on
 * each change, so a new filter recolours tens of thousands of hexes without rebuilding them.
 */
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import type { HexShapes } from '~/lib/richness/hexShapes';
import { FRAGMENT_SHADER, TABLE_WIDTH, vertexShader } from './hexValueShaders';

const VALUES = 4;
const CORNER_BYTES = 16;
const OWNER_BYTES = 4;

/** A colour's red, green and blue, each 0 to 1. */
export type Rgb = [number, number, number];

/** How the hexes look: the ramp, where each colour after the first starts, and which value they show. */
export interface HexLook {
  colours: Rgb[];
  bins: number[];
  /** Hexes with too few records to judge. */
  bare: Rgb;
  opacity: number;
  /** Coloured by the step on the recording scale, rather than by likely species. */
  isByStep: boolean;
}

/** The layer, and how to change it. */
export interface HexValueLayer extends CustomLayerInterface {
  /** Four numbers for each hex: likely species, step (`RECORDING_STEPS`), records and one unused. */
  setValues: (values: Float32Array) => void;
  setLook: (look: HexLook) => void;
}

/** A `#rrggbb` colour as numbers. */
export function parseHexColour(colour: string): Rgb {
  const channel = (at: number) => parseInt(colour.slice(at, at + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

function compile(gl: WebGL2RenderingContext, kind: number, source: string): WebGLShader {
  const shader = gl.createShader(kind)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Hex shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, vertex: string): WebGLProgram {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  return program;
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

type ProjectionData = CustomRenderMethodInput['defaultProjectionData'];

function setUniforms(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  projection: ProjectionData,
  look: HexLook,
): void {
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniformMatrix4fv(at('u_projection_matrix'), false, projection.mainMatrix);
  gl.uniformMatrix4fv(at('u_projection_fallback_matrix'), false, projection.fallbackMatrix);
  gl.uniform4f(at('u_projection_tile_mercator_coords'), ...projection.tileMercatorCoords);
  gl.uniform4f(at('u_projection_clipping_plane'), ...projection.clippingPlane);
  gl.uniform1f(at('u_projection_transition'), projection.projectionTransition);
  gl.uniform3fv(at('colours'), look.colours.flat());
  gl.uniform1fv(at('bins'), look.bins);
  gl.uniform3fv(at('bare'), look.bare);
  gl.uniform1f(at('opacity'), look.opacity);
  gl.uniform1i(at('isByStep'), Number(look.isByStep));
  gl.uniform1i(at('table'), 0);
  gl.uniform2f(at('screen'), gl.drawingBufferWidth, gl.drawingBufferHeight);
}

/** Blends over the map, whatever the last layer left set. */
function resetDrawing(gl: WebGL2RenderingContext): void {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);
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

const programsByContext = new WeakMap<WebGL2RenderingContext, Map<string, WebGLProgram>>();

/** The program for the projection MapLibre is drawing with (the globe, the flat map), linked once for every layer. */
function programFor(gl: WebGL2RenderingContext, input: CustomRenderMethodInput): WebGLProgram {
  const { variantName, vertexShaderPrelude, define } = input.shaderData;
  const programs = programsByContext.get(gl) ?? new Map<string, WebGLProgram>();
  programsByContext.set(gl, programs);
  const program = programs.get(variantName) ?? link(gl, vertexShader(vertexShaderPrelude, define));
  programs.set(variantName, program);
  return program;
}

/**
 * Creates the layer. It draws nothing until it has both values and a look.
 * @param id The layer's id in the style.
 */
export function createHexValueLayer(id: string, shapes: HexShapes): HexValueLayer {
  let map: MlMap | undefined;
  let context: { gl: WebGL2RenderingContext; buffers: HexBuffers } | undefined;
  let values: Float32Array | undefined;
  let look: HexLook | undefined;

  return {
    id,
    type: 'custom',
    renderingMode: '2d',
    onAdd(owner, anyGl) {
      const gl = anyGl as WebGL2RenderingContext;
      map = owner;
      const cornerCount = shapes.triangles.length;
      const buffers = { ...sendShapes(gl, shapes), table: gl.createTexture(), cornerCount };
      context = { gl, buffers };
      if (values) sendTable(gl, buffers.table, values);
    },
    onRemove() {
      if (context) freeBuffers(context.gl, context.buffers);
      context = undefined;
    },
    render(_gl, input) {
      if (!context || !values || !look) return;
      const { gl, buffers } = context;
      const program = programFor(gl, input);
      gl.useProgram(program);
      setUniforms(gl, program, input.defaultProjectionData, look);
      drawHexes(gl, buffers);
    },
    setValues(next) {
      values = next;
      if (context) sendTable(context.gl, context.buffers.table, next);
      map?.triggerRepaint();
    },
    setLook(next) {
      look = next;
      map?.triggerRepaint();
    },
  };
}
