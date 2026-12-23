/** The graphics programs of our own map layers: compiled once for each projection MapLibre draws with. */
import type { CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';

/** A layer's shaders. The vertex shader is built around MapLibre's projection code, which has `projectTile`. */
export interface LayerShaders {
  vertex: (prelude: string, define: string) => string;
  fragment: string;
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

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  return program;
}

function setProjection(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  projection: CustomRenderMethodInput['defaultProjectionData'],
): void {
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniformMatrix4fv(at('u_projection_matrix'), false, projection.mainMatrix);
  gl.uniformMatrix4fv(at('u_projection_fallback_matrix'), false, projection.fallbackMatrix);
  gl.uniform4f(at('u_projection_tile_mercator_coords'), ...projection.tileMercatorCoords);
  gl.uniform4f(at('u_projection_clipping_plane'), ...projection.clippingPlane);
  gl.uniform1f(at('u_projection_transition'), projection.projectionTransition);
  gl.uniform2f(at('screen'), gl.drawingBufferWidth, gl.drawingBufferHeight);
}

/**
 * Keeps the programs of one kind of layer, shared by every layer of that kind on a map.
 * @returns Puts the program for the projection in use to work, with MapLibre's projection and `screen` (the canvas's
 * size in pixels) set, and returns it for the layer's own uniforms.
 */
export function createPrograms({ vertex, fragment }: LayerShaders) {
  const programsByContext = new WeakMap<WebGL2RenderingContext, Map<string, WebGLProgram>>();

  return (gl: WebGL2RenderingContext, input: CustomRenderMethodInput): WebGLProgram => {
    const { variantName, vertexShaderPrelude, define } = input.shaderData;
    const programs = programsByContext.get(gl) ?? new Map<string, WebGLProgram>();
    programsByContext.set(gl, programs);
    const program = programs.get(variantName) ?? link(gl, vertex(vertexShaderPrelude, define), fragment);
    programs.set(variantName, program);
    gl.useProgram(program);
    setProjection(gl, program, input.defaultProjectionData);
    return program;
  };
}

/** How far, in degrees, a hexagon can reach past the antimeridian: the coarsest are 3.6 degrees wide. */
const REACH_PAST_EDGE = 4;

/** Which copies of the world are in view, 0 the one from -180 to 180. The globe has just that one. */
function worldsInView(map: MlMap): number[] {
  if (!map.getRenderWorldCopies()) return [0];
  const bounds = map.getBounds();
  const worldOf = (lng: number) => Math.floor((lng + 180) / 360);
  const first = worldOf(bounds.getWest() - REACH_PAST_EDGE);
  const last = worldOf(bounds.getEast() + REACH_PAST_EDGE);
  return Array.from({ length: last - first + 1 }, (_world, index) => first + index);
}

/** The projection moved so many worlds east: a world is one Mercator unit across, the matrix's first column. */
function movedEast(matrix: ArrayLike<number>, worlds: number): Float32Array {
  const moved = Float64Array.from(matrix);
  for (let row = 0; row < 4; row++) moved[12 + row]! += worlds * moved[row]!;
  return Float32Array.from(moved);
}

/**
 * Draws once for each copy of the world in view, as MapLibre draws our own layers in one copy only.
 * @param program In use, from `createPrograms`.
 */
export function drawInEachWorld(
  { map, gl, program }: { map: MlMap; gl: WebGL2RenderingContext; program: WebGLProgram },
  input: CustomRenderMethodInput,
  draw: () => void,
): void {
  const matrixAt = gl.getUniformLocation(program, 'u_projection_matrix');
  for (const world of worldsInView(map)) {
    gl.uniformMatrix4fv(matrixAt, false, movedEast(input.defaultProjectionData.mainMatrix, world));
    draw();
  }
}

/** Blends over the map, whatever the last layer left set. */
export function resetDrawing(gl: WebGL2RenderingContext): void {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);
}
