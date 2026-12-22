/** The share GIF: frames in, one looping GIF file out. */
import { startGif } from '~/lib/share/gif';

/** A frame of one colour. */
function frame(width: number, height: number, [red, green, blue]: [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let offset = 0; offset < data.length; offset += 4) data.set([red, green, blue, 255], offset);
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

/** Where each frame's graphic control block starts: introducer, label, block size. */
const FRAME_CONTROL = [0x21, 0xf9, 0x04];

/** The offsets of a run of bytes. */
function offsetsOf(bytes: Uint8Array, run: number[]): number[] {
  return [...bytes.keys()].filter((offset) => run.every((byte, index) => bytes[offset + index] === byte));
}

describe('startGif', () => {
  it('writes one GIF that loops for ever, holding every frame for its time', async () => {
    const writer = startGif(500);
    writer.addFrame(frame(4, 2, [255, 0, 0]));
    writer.addFrame(frame(4, 2, [0, 0, 255]));
    const gif = writer.finish();
    expect(gif.type).toBe('image/gif');
    const bytes = new Uint8Array(await gif.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.slice(0, 6)).toBe('GIF89a');

    const frames = offsetsOf(bytes, FRAME_CONTROL);
    expect(frames).toHaveLength(2);
    // The delay follows the flags, in hundredths of a second, low byte first.
    expect(frames.map((offset) => bytes[offset + 4]! + bytes[offset + 5]! * 256)).toEqual([50, 50]);
    // The looping block's name, then its count: 0 is for ever.
    const loop = text.indexOf('NETSCAPE2.0') + 'NETSCAPE2.0'.length;
    expect([...bytes.slice(loop, loop + 5)]).toEqual([3, 1, 0, 0, 0]);
  });
});
