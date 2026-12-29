/** The graphics programs of our own map layers: compiled once for each projection MapLibre draws with. */
import type { CustomRenderMethodInput } from 'maplibre-gl';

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
    throw new Error(`Map layer shader: ${gl.getShaderInfoLog(shader)}`);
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

/** Blends over the map, whatever the last layer left set. */
export function resetDrawing(gl: WebGL2RenderingContext): void {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);
}
