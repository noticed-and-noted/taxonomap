/**
 * A canvas over the map that can show colours brighter than white, on a screen with room for them (HDR). MapLibre's own
 * canvas can't, so this one is drawn with WebGPU, in the same frame as the map.
 */
import type { CustomRenderMethodInput } from 'maplibre-gl';
import type { Rgb } from './hexValueLayer';
import { GLOW_SHADER } from './glowShader';

/** What the shader reads for each tile: its `Draw`, whose size is also the least step WebGPU allows between two. */
const DRAW_BYTES = 256;
const DRAW_NUMBERS = DRAW_BYTES / Float32Array.BYTES_PER_ELEMENT;
/** Where each part of `Draw` starts, in numbers. */
const AT = { matrix: 0, fallback: 16, mercator: 32, clipping: 36, origin: 40, rest: 44, tints: 52 } as const;
const TINT_NUMBERS = 4;
/** A dot's place in its tile, across and down, and which tint it takes. */
export const BUSY_DOT_NUMBERS = 3;
const CORNERS = 6;
const FIRST_ROOM = 64;
/** Holds numbers past 1, which stand for brighter than white. */
const FORMAT = 'rgba16float';

type Projection = ReturnType<CustomRenderMethodInput['getProjectionData']>;

/** One tile's dots, and how to draw them. Sizes are in the canvas's own pixels. */
export interface GlowDraw {
  dots: GPUBuffer;
  count: number;
  projection: Projection;
  dotRadius: number;
  glowRadius: number;
}

/** What every tile of a frame shares. */
export interface GlowFrame {
  width: number;
  height: number;
  isGlobe: boolean;
  /** Colours by tint, where 1 is the screen's white. */
  tints: readonly Rgb[];
}

/** The canvas, and what draws on it. */
export interface GlowScreen {
  canvas: HTMLCanvasElement;
  /** Sends a tile's dots to the graphics card. */
  keep: (dots: Float32Array<ArrayBuffer>) => GPUBuffer;
  draw: (draws: readonly GlowDraw[], frame: GlowFrame) => void;
  close: () => void;
}

/** One tile's `Draw`, in the shader's order. */
function numbersOf({ projection, dotRadius, glowRadius }: GlowDraw, frame: GlowFrame): Float32Array {
  const numbers = new Float32Array(DRAW_NUMBERS);
  numbers.set(projection.mainMatrix, AT.matrix);
  numbers.set(projection.fallbackMatrix, AT.fallback);
  numbers.set(projection.tileMercatorCoords, AT.mercator);
  numbers.set(projection.clippingPlane, AT.clipping);
  numbers.set(projection.tileOrigin, AT.origin);
  const { width, height, isGlobe, tints } = frame;
  const shape = [projection.projectionTransition, isGlobe ? 1 : 0];
  numbers.set([...projection.tileOriginPosition, ...shape, width, height, dotRadius, glowRadius], AT.rest);
  tints.forEach((tint, index) => numbers.set(tint, AT.tints + index * TINT_NUMBERS));
  return numbers;
}

function createPipeline(device: GPUDevice, layout: GPUBindGroupLayout): GPURenderPipeline {
  const module = device.createShaderModule({ code: GLOW_SHADER });
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const arrayStride = BUSY_DOT_NUMBERS * Float32Array.BYTES_PER_ELEMENT;
  const attributes: GPUVertexAttribute[] = [{ shaderLocation: 0, offset: 0, format: 'float32x3' }];
  return device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, buffers: [{ arrayStride, stepMode: 'instance', attributes }] },
    fragment: { module, targets: [{ format: FORMAT, blend: { color: over, alpha: over } }] },
  });
}

/** The buffer each tile's `Draw` goes in, made larger when a view has more tiles than it holds. */
function createDrawStore(device: GPUDevice, layout: GPUBindGroupLayout) {
  let room = 0;
  let buffer: GPUBuffer | undefined;
  let group: GPUBindGroup | undefined;

  return (draws: readonly GlowDraw[], frame: GlowFrame): GPUBindGroup => {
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

/** Draws frames onto the canvas. */
function createPainter(device: GPUDevice, context: GPUCanvasContext) {
  const layout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { hasDynamicOffset: true, minBindingSize: DRAW_BYTES },
      },
    ],
  });
  const pipeline = createPipeline(device, layout);
  const storeDraws = createDrawStore(device, layout);

  return (draws: readonly GlowDraw[], frame: GlowFrame): void => {
    const group = storeDraws(draws, frame);
    const encoder = device.createCommandEncoder();
    const view = context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipeline);
    draws.forEach(({ dots, count }, index) => {
      pass.setBindGroup(0, group, [index * DRAW_BYTES]);
      pass.setVertexBuffer(0, dots);
      pass.draw(CORNERS, count);
    });
    pass.end();
    device.queue.submit([encoder.finish()]);
  };
}

function createCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  return canvas;
}

/** Sets a canvas up for colours past white, if the browser can: one that can't leaves the setting out. */
function setExtended(context: GPUCanvasContext, device: GPUDevice): boolean {
  context.configure({ device, format: FORMAT, alphaMode: 'premultiplied', toneMapping: { mode: 'extended' } });
  return context.getConfiguration?.()?.toneMapping?.mode === 'extended';
}

/**
 * Opens a screen for the glow.
 * @param onLost Called if the graphics card drops it, as a sleeping computer may.
 * @returns Null where the browser or its graphics card can't.
 */
export async function openGlowScreen(onLost: () => void): Promise<GlowScreen | null> {
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter?.requestDevice();
  const canvas = createCanvas();
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!device || !context || !setExtended(context, device)) {
    device?.destroy();
    return null;
  }
  let isClosed = false;
  // Its own reason doesn't tell: a graphics process that stopped also says the device was destroyed.
  void device.lost.then(() => {
    if (!isClosed) onLost();
  });
  const paint = createPainter(device, context);

  return {
    canvas,
    keep(dots) {
      const buffer = device.createBuffer({
        size: dots.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      device.queue.writeBuffer(buffer, 0, dots);
      return buffer;
    },
    draw(draws, frame) {
      // Setting a canvas's size clears it, so only when it changed.
      if (canvas.width !== frame.width) canvas.width = frame.width;
      if (canvas.height !== frame.height) canvas.height = frame.height;
      paint(draws, frame);
    },
    close() {
      isClosed = true;
      canvas.remove();
      device.destroy();
    },
  };
}
