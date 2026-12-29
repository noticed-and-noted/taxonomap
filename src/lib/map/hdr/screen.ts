/**
 * A canvas under the map that can show colours brighter than white, on a screen with room for them (HDR). MapLibre's own
 * canvas can't, so this one is drawn with WebGPU, in the same frame as the map.
 */
import { createDotPass, LIGHT_FORMAT, type DotFrame, type TileDraw } from './dotPass';
import { bloomShare, coverPass, createEffects, createTargets, type EffectFrame, type Targets } from './effects';

/** A flare's light at its middle, as a share of its dot's. */
const FLARE_LIGHT = 0.5;

/** Everything a frame needs but the dots. */
export type HdrFrame = DotFrame & EffectFrame;

/** The canvas, and what draws on it. */
export interface HdrScreen {
  canvas: HTMLCanvasElement;
  /** Sends a tile's dots to the graphics card. */
  keep: (dots: Float32Array<ArrayBuffer>) => GPUBuffer;
  /** Takes a copy of the map as it is, to draw over. */
  copyMap: (map: HTMLCanvasElement) => void;
  draw: (draws: readonly TileDraw[], frame: HdrFrame) => void;
  close: () => void;
}

/** Draws frames onto the canvas. */
function createPainter(device: GPUDevice, context: GPUCanvasContext) {
  const dotPass = createDotPass(device);
  const effects = createEffects(device);
  let targets: Targets | undefined;
  let turn: 0 | 1 = 0;

  const targetsFor = (width: number, height: number): Targets => {
    if (targets && targets.width === width && targets.height === height) return targets;
    targets?.destroy();
    targets = createTargets(device, width, height);
    return targets;
  };

  return {
    copyMap(source: HTMLCanvasElement) {
      const size = [source.width, source.height] as const;
      const texture = targetsFor(...size).under;
      device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: true }, size);
    },
    paint(draws: readonly TileDraw[], frame: HdrFrame) {
      const current = targetsFor(frame.width, frame.height);
      const last = current.dots[turn];
      turn = turn === 0 ? 1 : 0;
      const dots = current.dots[turn];
      const encoder = device.createCommandEncoder();
      dotPass.prepare(draws, frame, FLARE_LIGHT / bloomShare(frame.spread));
      coverPass(encoder, dots, 'clear', (pass) => {
        if (frame.trail > 0) effects.drawTrail(pass, last, frame);
        dotPass.drawDots(pass, draws);
      });
      if (frame.spread !== null) effects.drawBloom(encoder, dots, current, frame.spread);
      // With the bloom, not the dots, whose trails would smear their rays into sheets.
      const flaresOver = frame.spread === null ? 'clear' : 'load';
      coverPass(encoder, current.bloom[0]!, flaresOver, (pass) => dotPass.drawFlares(pass, draws));
      effects.compose(encoder, context.getCurrentTexture().createView(), { dots, targets: current, frame });
      device.queue.submit([encoder.finish()]);
    },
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
  context.configure({ device, format: LIGHT_FORMAT, alphaMode: 'opaque', toneMapping: { mode: 'extended' } });
  return context.getConfiguration?.()?.toneMapping?.mode === 'extended';
}

/**
 * Opens a screen for the HDR mode.
 * @param onLost Called if the graphics card drops it, as a sleeping computer may.
 * @returns Null where the browser or its graphics card can't.
 */
export async function openHdrScreen(onLost: () => void): Promise<HdrScreen | null> {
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
  const { copyMap, paint } = createPainter(device, context);

  return {
    canvas,
    copyMap,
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
