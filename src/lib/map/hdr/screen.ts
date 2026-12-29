/**
 * A canvas under the map for the dots' light. On a screen with room above white (HDR) it goes there, as MapLibre's own
 * canvas can't, so this one is drawn with WebGPU, in the same frame as the map.
 */
import { createDotPass, LIGHT_FORMAT, type DotFrame, type TileDraw } from './dotPass';
import { coverPass, createEffects, createTargets, type EffectFrame, type Targets } from './effects';

/** Everything a frame needs but the dots. */
export type HdrFrame = DotFrame & EffectFrame;

/** The canvas, and what draws on it. */
export interface HdrScreen {
  canvas: HTMLCanvasElement;
  /** Whether the browser lets the canvas go past white. */
  isPastWhite: boolean;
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
      const encoder = device.createCommandEncoder();
      dotPass.prepare(draws, frame);
      coverPass(encoder, current.dots, 'clear', (pass) => dotPass.draw(pass, draws));
      if (frame.bloom > 0) effects.drawBloom(encoder, current, frame.bloom);
      effects.compose(encoder, context.getCurrentTexture().createView(), current, frame);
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

/** Sets a canvas up for light past white, and says whether the browser can: one that can't leaves the setting out. */
function setExtended(context: GPUCanvasContext, device: GPUDevice): boolean {
  context.configure({ device, format: LIGHT_FORMAT, alphaMode: 'opaque', toneMapping: { mode: 'extended' } });
  return context.getConfiguration?.()?.toneMapping?.mode === 'extended';
}

/**
 * Opens a canvas for the dots' light.
 * @param onLost Called if the graphics card drops it, as a sleeping computer may.
 * @returns Null where the browser or its graphics card can't.
 */
export async function openHdrScreen(onLost: () => void): Promise<HdrScreen | null> {
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter?.requestDevice();
  const canvas = createCanvas();
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!device || !context) {
    device?.destroy();
    return null;
  }
  const isPastWhite = setExtended(context, device);
  let isClosed = false;
  // Its own reason doesn't tell: a graphics process that stopped also says the device was destroyed.
  void device.lost.then(() => {
    if (!isClosed) onLost();
  });
  const { copyMap, paint } = createPainter(device, context);

  return {
    canvas,
    isPastWhite,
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
