/** Draws the HDR mode's dots, and the flares of the busiest, into a picture of light. */
import type { CustomRenderMethodInput } from 'maplibre-gl';
import { DOT_SHADER } from './dotShader';
import { LIGHT_NUMBERS, LIGHTS } from './lights';
import { DOT_NUMBERS } from './readDots';

/** Holds numbers past 1, which stand for brighter than white. */
export const LIGHT_FORMAT = 'rgba16float';

/** What the shader reads for each tile: its `Draw`, whose size is also the least step WebGPU allows between two. */
const DRAW_BYTES = 256;
const DRAW_NUMBERS = DRAW_BYTES / Float32Array.BYTES_PER_ELEMENT;
/** Where each part of `Draw` starts, in numbers. */
const AT = { matrix: 0, fallback: 16, mercator: 32, clipping: 36, origin: 40, rest: 44 } as const;
/** The shader's `Frame` before its table of lights, in numbers. */
const FRAME_HEAD_NUMBERS = 4;
const FRAME_NUMBERS = FRAME_HEAD_NUMBERS + LIGHTS * LIGHT_NUMBERS;
const CORNERS = 6;
const FIRST_ROOM = 64;

/** MapLibre's projection of a tile. */
export type Projection = ReturnType<CustomRenderMethodInput['getProjectionData']>;

/** One tile's dots, and how to draw them. Sizes are in the canvas's own pixels. */
export interface TileDraw {
  dots: GPUBuffer;
  count: number;
  /** How many of the last, the busiest, have a flare. */
  flares: number;
  projection: Projection;
  dotRadius: number;
  /** The records, as a power of two, with the brightest light. */
  logPeak: number;
}

/** What every tile of a picture shares. */
export interface DotFrame {
  width: number;
  height: number;
  isGlobe: boolean;
  /** The light by records (lights.ts). */
  lights: Float32Array<ArrayBuffer>;
  /** How long a flare's rays are. */
  flareRadius: number;
  /** The share of its light by which a dot shimmers. */
  twinkle: number;
  seconds: number;
}

/** One tile's `Draw`, in the shader's order. */
function numbersOf({ projection, dotRadius, logPeak }: TileDraw, frame: DotFrame): Float32Array {
  const numbers = new Float32Array(DRAW_NUMBERS);
  numbers.set(projection.mainMatrix, AT.matrix);
  numbers.set(projection.fallbackMatrix, AT.fallback);
  numbers.set(projection.tileMercatorCoords, AT.mercator);
  numbers.set(projection.clippingPlane, AT.clipping);
  numbers.set(projection.tileOrigin, AT.origin);
  const shape = [projection.projectionTransition, frame.isGlobe ? 1 : 0];
  numbers.set([...projection.tileOriginPosition, ...shape, frame.width, frame.height, dotRadius, logPeak], AT.rest);
  return numbers;
}

/** The pipelines: of dots over each other the brightest shows, and flares add to what is there. */
function createPipelines(device: GPUDevice, bindGroupLayouts: GPUBindGroupLayout[]) {
  const module = device.createShaderModule({ code: DOT_SHADER });
  const layout = device.createPipelineLayout({ bindGroupLayouts });
  const brightest: GPUBlendComponent = { operation: 'max', srcFactor: 'one', dstFactor: 'one' };
  const added: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' };
  const arrayStride = DOT_NUMBERS * Float32Array.BYTES_PER_ELEMENT;
  const attributes: GPUVertexAttribute[] = [{ shaderLocation: 0, offset: 0, format: 'float32x3' }];
  const pipelineOf = (shape: 'dot' | 'flare', blend: GPUBlendComponent) =>
    device.createRenderPipeline({
      layout,
      vertex: { module, entryPoint: `place_${shape}`, buffers: [{ arrayStride, stepMode: 'instance', attributes }] },
      fragment: {
        module,
        entryPoint: `shade_${shape}`,
        targets: [{ format: LIGHT_FORMAT, blend: { color: blend, alpha: blend } }],
      },
    });
  return { dot: pipelineOf('dot', brightest), flare: pipelineOf('flare', added) };
}

/** The buffer each tile's `Draw` goes in, made larger when a view has more tiles than it holds. */
function createDrawStore(device: GPUDevice, layout: GPUBindGroupLayout) {
  let room = 0;
  let buffer: GPUBuffer | undefined;
  let group: GPUBindGroup | undefined;

  return (draws: readonly TileDraw[], frame: DotFrame): GPUBindGroup => {
    if (!buffer || !group || draws.length > room) {
      buffer?.destroy();
      room = Math.max(FIRST_ROOM, draws.length * 2);
      buffer = device.createBuffer({
        size: room * DRAW_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const resource = { buffer, size: DRAW_BYTES };
      group = device.createBindGroup({ layout, entries: [{ binding: 0, resource }] });
    }
    const numbers = new Float32Array(draws.length * DRAW_NUMBERS);
    draws.forEach((draw, index) => numbers.set(numbersOf(draw, frame), index * DRAW_NUMBERS));
    device.queue.writeBuffer(buffer, 0, numbers);
    return group;
  };
}

function createLayout(device: GPUDevice, buffer: GPUBufferBindingLayout): GPUBindGroupLayout {
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  return device.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer }] });
}

/** Draws the tiles of a picture, once `prepare` has sent their numbers, into passes someone else opened. */
export interface DotPass {
  prepare: (draws: readonly TileDraw[], frame: DotFrame, flareLight: number) => void;
  drawDots: (pass: GPURenderPassEncoder, draws: readonly TileDraw[]) => void;
  drawFlares: (pass: GPURenderPassEncoder, draws: readonly TileDraw[]) => void;
}

/** Keeps the numbers every tile of a picture shares. */
function createFrameStore(device: GPUDevice, layout: GPUBindGroupLayout) {
  const numbers = new Float32Array(FRAME_NUMBERS);
  const buffer = device.createBuffer({
    size: numbers.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return {
    group: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer } }] }),
    write({ seconds, twinkle, flareRadius, lights }: DotFrame, flareLight: number) {
      numbers.set([seconds, twinkle, flareRadius, flareLight]);
      numbers.set(lights, FRAME_HEAD_NUMBERS);
      device.queue.writeBuffer(buffer, 0, numbers);
    },
  };
}

/** Sets up the drawing of dots on a graphics card. */
export function createDotPass(device: GPUDevice): DotPass {
  const drawLayout = createLayout(device, { hasDynamicOffset: true, minBindingSize: DRAW_BYTES });
  const frameLayout = createLayout(device, {});
  const pipelines = createPipelines(device, [drawLayout, frameLayout]);
  const storeDraws = createDrawStore(device, drawLayout);
  const frames = createFrameStore(device, frameLayout);
  let drawGroup: GPUBindGroup;

  const drawWith = (pipeline: GPURenderPipeline, shownOf: (draw: TileDraw) => number): DotPass['drawDots'] => {
    return (pass, draws) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(1, frames.group);
      draws.forEach((draw, index) => {
        const shown = shownOf(draw);
        if (shown === 0) return;
        pass.setBindGroup(0, drawGroup, [index * DRAW_BYTES]);
        pass.setVertexBuffer(0, draw.dots);
        pass.draw(CORNERS, shown, 0, draw.count - shown);
      });
    };
  };
  return {
    prepare(draws, frame, flareLight) {
      drawGroup = storeDraws(draws, frame);
      frames.write(frame, flareLight);
    },
    drawDots: drawWith(pipelines.dot, ({ count }) => count),
    drawFlares: drawWith(pipelines.flare, ({ flares }) => flares),
  };
}
