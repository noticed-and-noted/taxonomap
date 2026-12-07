/** Turns the share card's frames into one looping GIF. */
import { applyPalette, GIFEncoder, quantize } from 'gifenc';

/** A GIF holds at most 256 colours; each frame picks its own, so the ramp stays smooth as cells change. */
const MAX_COLOURS = 256;

/** A GIF being written, a frame at a time so their pixels needn't all be held at once. */
export interface GifWriter {
  /** Adds a frame's pixels; every frame is the same size. */
  addFrame: (frame: ImageData) => void;
  finish: () => Blob;
}

/**
 * Starts a GIF that loops forever.
 * @param delayMs How long each frame shows.
 */
export function startGif(delayMs: number): GifWriter {
  const encoder = GIFEncoder();
  return {
    addFrame: (frame) => {
      const palette = quantize(frame.data, MAX_COLOURS);
      const indexed = applyPalette(frame.data, palette);
      encoder.writeFrame(indexed, frame.width, frame.height, { palette, delay: delayMs });
    },
    finish: () => {
      encoder.finish();
      return new Blob([encoder.bytes()], { type: 'image/gif' });
    },
  };
}
