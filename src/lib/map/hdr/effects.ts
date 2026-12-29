/** The HDR mode's effects, each drawn from one picture into another: trails, bloom, and putting the frame together. */
import { LIGHT_FORMAT } from './dotPass';
import { COMPOSE_SHADER, GROW_SHADER, SHRINK_SHADER, TRAIL_SHADER } from './effectShaders';

/** How many times the bloom's picture is halved: each time, its light spreads twice as far. */
const BLOOM_HALVINGS = [1, 2, 3, 4, 5, 6, 7] as const;
const COVER_CORNERS = 3;
const UNDER_FORMAT = 'rgba8unorm';
/** The shader's `Rim`, in numbers. */
const RIM_NUMBERS = 8;
/** A shader takes no fewer numbers than these at once, used or not. */
const AMOUNT_NUMBERS = 4;
/** The bloom's light when it is on, and how much a step adds to the finer one: least and most spread. */
const BLOOM_LIGHT = 1.6;
/** Light this bright, where 1 is white, gives half of itself to the bloom; dimmer light gives less. */
const BLOOM_FROM = 0.5;
const LEAST_SPREAD = 0.45;
const MOST_SPREAD = 1.25;

/** The globe's rim on the canvas, in its pixels, and how bright the air on it is. */
export interface Rim {
  x: number;
  y: number;
  radius: number;
  light: number;
}

/** How a frame is put together. */
export interface EffectFrame {
  /** The share of the last frame's light that stays; 0 for none. */
  trail: number;
  /** How far the bloom spreads, from 0 to 1; null for no bloom. */
  spread: number | null;
  rim: Rim;
  /** What shows round the globe, where 1 is white. */
  space: readonly [number, number, number];
}

/** The pictures a frame is drawn through, all made again when the canvas changes size. */
export interface Targets {
  width: number;
  height: number;
  /** The map under the dots. */
  under: GPUTexture;
  /** The dots of this frame and the last, by turns. */
  dots: readonly [GPUTextureView, GPUTextureView];
  /** The bloom, each half the size of the one before. */
  bloom: readonly GPUTextureView[];
  destroy: () => void;
}

/** Makes the pictures for a canvas of a size. */
export function createTargets(device: GPUDevice, width: number, height: number): Targets {
  const textures: GPUTexture[] = [];
  const create = (halvings: number, format: GPUTextureFormat, extraUsage = 0) => {
    const size = [width, height].map((side) => Math.max(1, side >> halvings));
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extraUsage;
    const texture = device.createTexture({ size, format, usage });
    textures.push(texture);
    return texture;
  };
  const lightView = (halvings: number) => create(halvings, LIGHT_FORMAT).createView();
  return {
    width,
    height,
    under: create(0, UNDER_FORMAT, GPUTextureUsage.COPY_DST),
    dots: [lightView(0), lightView(0)],
    bloom: BLOOM_HALVINGS.map(lightView),
    destroy: () => textures.forEach((texture) => texture.destroy()),
  };
}

/** Draws the effects. */
export interface Effects {
  /** The last frame's dots, dimmed, into an open pass. */
  drawTrail: (pass: GPURenderPassEncoder, last: GPUTextureView, frame: EffectFrame) => void;
  /** The dots' light spread wide, into the targets' bloom. */
  drawBloom: (encoder: GPUCommandEncoder, dots: GPUTextureView, targets: Targets, spread: number) => void;
  /** The map, the dots and the rest, onto the canvas. */
  compose: (encoder: GPUCommandEncoder, screen: GPUTextureView, parts: ComposeParts) => void;
}

/** What a finished frame is made from. */
export interface ComposeParts {
  dots: GPUTextureView;
  targets: Targets;
  frame: EffectFrame;
}

function createLayouts(device: GPUDevice) {
  const visibility = GPUShaderStage.FRAGMENT;
  const entries: GPUBindGroupLayoutEntry[] = [
    { binding: 0, visibility, sampler: {} },
    { binding: 1, visibility, texture: {} },
    { binding: 2, visibility, buffer: {} },
  ];
  const composeEntries: GPUBindGroupLayoutEntry[] = [
    { binding: 3, visibility, texture: {} },
    { binding: 4, visibility, texture: {} },
    { binding: 5, visibility, buffer: {} },
  ];
  return {
    simple: device.createBindGroupLayout({ entries }),
    compose: device.createBindGroupLayout({ entries: [...entries, ...composeEntries] }),
  };
}

const ADDED: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one' },
  alpha: { srcFactor: 'one', dstFactor: 'one' },
};

function createPipelines(device: GPUDevice, layouts: ReturnType<typeof createLayouts>) {
  const pipelineOf = (code: string, layout: GPUBindGroupLayout, blend?: GPUBlendState) => {
    const module = device.createShaderModule({ code });
    return device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module },
      fragment: { module, targets: [{ format: LIGHT_FORMAT, ...(blend && { blend }) }] },
    });
  };
  return {
    trail: pipelineOf(TRAIL_SHADER, layouts.simple),
    shrink: pipelineOf(SHRINK_SHADER, layouts.simple),
    grow: pipelineOf(GROW_SHADER, layouts.simple, ADDED),
    compose: pipelineOf(COMPOSE_SHADER, layouts.compose),
  };
}

/** Some numbers for a shader, written again in each frame. */
function createNumbers(device: GPUDevice, count: number) {
  const buffer = device.createBuffer({
    size: count * Float32Array.BYTES_PER_ELEMENT,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return {
    resource: { buffer },
    write: (numbers: number[]) => device.queue.writeBuffer(buffer, 0, new Float32Array(numbers)),
  };
}

/** How much of each step of the bloom adds to the one before. */
const growthOf = (spread: number) => LEAST_SPREAD + (MOST_SPREAD - LEAST_SPREAD) * spread;

/** How much of the bloom's picture to add to the frame: the same light in all however far it spreads; all of it with no bloom. */
export function bloomShare(spread: number | null): number {
  if (spread === null) return 1;
  const total = BLOOM_HALVINGS.reduce((sum, halvings) => sum + growthOf(spread) ** (halvings - 1), 0);
  return BLOOM_LIGHT / total;
}

/** Opens a pass over a whole picture and draws in it. */
export function coverPass(
  encoder: GPUCommandEncoder,
  view: GPUTextureView,
  loadOp: GPULoadOp,
  draw: (pass: GPURenderPassEncoder) => void,
) {
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp, storeOp: 'store' }] });
  draw(pass);
  pass.end();
}

/** What each effect is drawn with. */
function createKit(device: GPUDevice) {
  const layouts = createLayouts(device);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const entriesOf = (picture: GPUTextureView, amounts: GPUBufferBinding): GPUBindGroupEntry[] => [
    { binding: 0, resource: sampler },
    { binding: 1, resource: picture },
    { binding: 2, resource: amounts },
  ];
  return {
    pipelines: createPipelines(device, layouts),
    simpleGroup: (picture: GPUTextureView, amounts: GPUBufferBinding) =>
      device.createBindGroup({ layout: layouts.simple, entries: entriesOf(picture, amounts) }),
    composeGroup(picture: GPUTextureView, amounts: GPUBufferBinding, targets: Targets, rim: GPUBufferBinding) {
      const entries = [
        ...entriesOf(picture, amounts),
        { binding: 3, resource: targets.bloom[0]! },
        { binding: 4, resource: targets.under.createView() },
        { binding: 5, resource: rim },
      ];
      return device.createBindGroup({ layout: layouts.compose, entries });
    },
    /** Draws over the whole picture of a pass. */
    cover(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline, group: GPUBindGroup) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(COVER_CORNERS);
    },
  };
}

/** Sets up the effects on a graphics card. */
export function createEffects(device: GPUDevice): Effects {
  const { pipelines, simpleGroup, composeGroup, cover } = createKit(device);
  const trail = createNumbers(device, AMOUNT_NUMBERS);
  const growth = createNumbers(device, AMOUNT_NUMBERS);
  const bloomFrom = createNumbers(device, AMOUNT_NUMBERS);
  // Never written, so nought: all light goes on from one step to the next.
  const allLight = createNumbers(device, AMOUNT_NUMBERS);
  const bloomed = createNumbers(device, AMOUNT_NUMBERS);
  const rimNumbers = createNumbers(device, RIM_NUMBERS);

  return {
    drawTrail(pass, last, frame) {
      trail.write([frame.trail]);
      cover(pass, pipelines.trail, simpleGroup(last, trail.resource));
    },
    drawBloom(encoder, dots, { bloom }, spread) {
      growth.write([growthOf(spread)]);
      bloomFrom.write([BLOOM_FROM]);
      const pictures = [dots, ...bloom];
      bloom.forEach((view, step) => {
        const group = simpleGroup(pictures[step]!, (step === 0 ? bloomFrom : allLight).resource);
        coverPass(encoder, view, 'clear', (pass) => cover(pass, pipelines.shrink, group));
      });
      for (let step = bloom.length - 1; step > 0; step--) {
        const group = simpleGroup(bloom[step]!, growth.resource);
        coverPass(encoder, bloom[step - 1]!, 'load', (pass) => cover(pass, pipelines.grow, group));
      }
    },
    compose(encoder, screen, { dots, targets, frame }) {
      const { rim, space, spread } = frame;
      bloomed.write([bloomShare(spread)]);
      rimNumbers.write([rim.x, rim.y, rim.radius, rim.light, ...space]);
      const group = composeGroup(dots, bloomed.resource, targets, rimNumbers.resource);
      coverPass(encoder, screen, 'clear', (pass) => cover(pass, pipelines.compose, group));
    },
  };
}
