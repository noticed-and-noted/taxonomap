/** The dots' glow, drawn from one picture into another: the bloom, and putting the frame together. */
import { LIGHT_FORMAT } from './dotPass';
import { COMPOSE_SHADER, GROW_SHADER, SHRINK_SHADER } from './effectShaders';

/** How many times the bloom's picture is halved: each time, its light spreads twice as far. */
const BLOOM_HALVINGS = [1, 2, 3, 4, 5, 6, 7] as const;
const COVER_CORNERS = 3;
const UNDER_FORMAT = 'rgba8unorm';
/** A shader takes no fewer numbers than these at once, used or not. */
const AMOUNT_NUMBERS = 4;
/** The bloom's light, whole once it spreads this far; below that it fades to none. */
const BLOOM_LIGHT = 1.6;
const WHOLE_FROM = 0.1;
/** Light this bright, where 1 is white, gives half of itself to the bloom; dimmer light gives less. */
const BLOOM_FROM = 0.5;
/** How much each step of the bloom adds to the finer one, at the least and most spread. */
const LEAST_SPREAD = 0.45;
const MOST_SPREAD = 1.25;

/** How a frame is put together. */
export interface EffectFrame {
  /** How far the bloom spreads, from 0 (no bloom) to 1. */
  bloom: number;
  /** Times the dots' usual light. */
  brightness: number;
  /** Whether the screen shows light past white. */
  isHdr: boolean;
  /** What shows round the globe, where 1 is white. */
  space: readonly [number, number, number];
}

/** The pictures a frame is drawn through, all made again when the canvas changes size. */
export interface Targets {
  width: number;
  height: number;
  /** The map under the dots. */
  under: GPUTexture;
  dots: GPUTextureView;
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
    dots: lightView(0),
    bloom: BLOOM_HALVINGS.map(lightView),
    destroy: () => textures.forEach((texture) => texture.destroy()),
  };
}

/** Draws the effects. */
export interface Effects {
  /** The dots' light spread wide, into the targets' bloom. */
  drawBloom: (encoder: GPUCommandEncoder, targets: Targets, bloom: number) => void;
  /** The map, the dots and their bloom, onto the canvas. */
  compose: (encoder: GPUCommandEncoder, screen: GPUTextureView, targets: Targets, frame: EffectFrame) => void;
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

/** How much of the bloom's picture to add to the frame: the same light in all however far it spreads, but for the least. */
export function bloomShare(bloom: number): number {
  const total = BLOOM_HALVINGS.reduce((sum, halvings) => sum + growthOf(bloom) ** (halvings - 1), 0);
  return (BLOOM_LIGHT / total) * Math.min(1, bloom / WHOLE_FROM);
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
    composeGroup(targets: Targets, amounts: GPUBufferBinding, space: GPUBufferBinding) {
      const entries = [
        ...entriesOf(targets.dots, amounts),
        { binding: 3, resource: targets.bloom[0]! },
        { binding: 4, resource: targets.under.createView() },
        { binding: 5, resource: space },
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
  const growth = createNumbers(device, AMOUNT_NUMBERS);
  const bloomFrom = createNumbers(device, AMOUNT_NUMBERS);
  // Never written, so nought: all light goes on from one step to the next.
  const allLight = createNumbers(device, AMOUNT_NUMBERS);
  const amounts = createNumbers(device, AMOUNT_NUMBERS);
  const space = createNumbers(device, AMOUNT_NUMBERS);

  return {
    drawBloom(encoder, targets, bloom) {
      growth.write([growthOf(bloom)]);
      bloomFrom.write([BLOOM_FROM]);
      const pictures = [targets.dots, ...targets.bloom];
      targets.bloom.forEach((view, step) => {
        const group = simpleGroup(pictures[step]!, (step === 0 ? bloomFrom : allLight).resource);
        coverPass(encoder, view, 'clear', (pass) => cover(pass, pipelines.shrink, group));
      });
      for (let step = targets.bloom.length - 1; step > 0; step--) {
        const group = simpleGroup(targets.bloom[step]!, growth.resource);
        coverPass(encoder, targets.bloom[step - 1]!, 'load', (pass) => cover(pass, pipelines.grow, group));
      }
    },
    compose(encoder, screen, targets, frame) {
      amounts.write([bloomShare(frame.bloom), frame.brightness, frame.isHdr ? 1 : 0]);
      space.write([...frame.space]);
      const group = composeGroup(targets, amounts.resource, space.resource);
      coverPass(encoder, screen, 'clear', (pass) => cover(pass, pipelines.compose, group));
    },
  };
}
