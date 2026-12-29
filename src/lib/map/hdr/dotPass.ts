/** Draws the dots into a picture of light. */
import type { CustomRenderMethodInput } from 'maplibre-gl';
import { DOT_SHADER } from './dotShader';
import { LIGHT_NUMBERS, LIGHTS } from './lights';
import { DOT_NUMBERS } from './readDots';
import type { TileArea } from './tilesToDraw';

/** Holds numbers past 1, which stand for brighter than white. */
export const LIGHT_FORMAT = 'rgba16float';

/** What the shader reads for each tile: its `Draw`, whose size is also the least step WebGPU allows between two. */
const DRAW_BYTES = 256;
const DRAW_NUMBERS = DRAW_BYTES / Float32Array.BYTES_PER_ELEMENT;
/** Where each part of `Draw` starts, in numbers. */
const AT = { matrix: 0, fallback: 16, mercator: 32, clipping: 36, origin: 40, rest: 44, area: 52, light: 56 } as const;
/** Past every dot, those near the poles included, which lie outside their tile. */
const FAR = 1e30;
const EVERYWHERE: TileArea = [-FAR, -FAR, FAR, FAR];
const CORNERS = 6;
const FIRST_ROOM = 64;

/** MapLibre's projection of a tile. */
export type Projection = ReturnType<CustomRenderMethodInput['getProjectionData']>;

/** One tile's dots, and how to draw them. Sizes are in the canvas's own pixels. */
export interface TileDraw {
  dots: GPUBuffer;
  count: number;
  projection: Projection;
  /** The part of the tile to draw; all of it when not given. */
  area?: TileArea | undefined;
  dotRadius: number;
  /** The records, as a power of two, with the brightest light. */
  logPeak: number;
  /** Times the light its records give. */
  light: number;
}

/** What every tile of a picture shares. */
export interface DotFrame {
  width: number;
  height: number;
  isGlobe: boolean;
  /** The light by records (lights.ts). */
  lights: Float32Array<ArrayBuffer>;
}

/** One tile's `Draw`, in the shader's order. */
function numbersOf(
  { projection, area = EVERYWHERE, dotRadius, logPeak, light }: TileDraw,
  frame: DotFrame,
): Float32Array {
  const numbers = new Float32Array(DRAW_NUMBERS);
  numbers.set(projection.mainMatrix, AT.matrix);
  numbers.set(projection.fallbackMatrix, AT.fallback);
  numbers.set(projection.tileMercatorCoords, AT.mercator);
  numbers.set(projection.clippingPlane, AT.clipping);
  numbers.set(projection.tileOrigin, AT.origin);
  const shape = [projection.projectionTransition, frame.isGlobe ? 1 : 0];
  numbers.set([...projection.tileOriginPosition, ...shape, frame.width, frame.height, dotRadius, logPeak], AT.rest);
  numbers.set(area, AT.area);
  numbers[AT.light] = light;
  return numbers;
}

/** The pipeline: of dots over each other the brightest shows. */
function createPipeline(device: GPUDevice, bindGroupLayouts: GPUBindGroupLayout[]) {
  const module = device.createShaderModule({ code: DOT_SHADER });
  const brightest: GPUBlendComponent = { operation: 'max', srcFactor: 'one', dstFactor: 'one' };
  const arrayStride = DOT_NUMBERS * Float32Array.BYTES_PER_ELEMENT;
  const attributes: GPUVertexAttribute[] = [{ shaderLocation: 0, offset: 0, format: 'float32x3' }];
  return device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts }),
    vertex: { module, buffers: [{ arrayStride, stepMode: 'instance', attributes }] },
    fragment: { module, targets: [{ format: LIGHT_FORMAT, blend: { color: brightest, alpha: brightest } }] },
  });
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

/** Draws the tiles of a picture, once `prepare` has sent their numbers, into a pass someone else opened. */
export interface DotPass {
  prepare: (draws: readonly TileDraw[], frame: DotFrame) => void;
  draw: (pass: GPURenderPassEncoder, draws: readonly TileDraw[]) => void;
}

/** Keeps the lights every tile of a picture shares. */
function createLightStore(device: GPUDevice, layout: GPUBindGroupLayout) {
  const buffer = device.createBuffer({
    size: LIGHTS * LIGHT_NUMBERS * Float32Array.BYTES_PER_ELEMENT,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return {
    group: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer } }] }),
    write: (lights: DotFrame['lights']) => device.queue.writeBuffer(buffer, 0, lights),
  };
}

/** Sets up the drawing of dots on a graphics card. */
export function createDotPass(device: GPUDevice): DotPass {
  const drawLayout = createLayout(device, { hasDynamicOffset: true, minBindingSize: DRAW_BYTES });
  const lightLayout = createLayout(device, {});
  const pipeline = createPipeline(device, [drawLayout, lightLayout]);
  const storeDraws = createDrawStore(device, drawLayout);
  const lightStore = createLightStore(device, lightLayout);
  let drawGroup: GPUBindGroup;

  return {
    prepare(draws, frame) {
      drawGroup = storeDraws(draws, frame);
      lightStore.write(frame.lights);
    },
    draw(pass, draws) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(1, lightStore.group);
      draws.forEach(({ dots, count }, index) => {
        pass.setBindGroup(0, drawGroup, [index * DRAW_BYTES]);
        pass.setVertexBuffer(0, dots);
        pass.draw(CORNERS, count);
      });
    },
  };
}
