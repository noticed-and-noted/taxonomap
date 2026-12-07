/** The share GIF: frames in, one looping GIF file out. */
import { startGif } from '~/lib/share/gif';

/** A frame of one colour. */
function frame(width: number, height: number, [red, green, blue]: [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let offset = 0; offset < data.length; offset += 4) data.set([red, green, blue, 255], offset);
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

describe('startGif', () => {
  it('writes one GIF holding every frame', async () => {
    const writer = startGif(500);
    writer.addFrame(frame(4, 2, [255, 0, 0]));
    writer.addFrame(frame(4, 2, [0, 0, 255]));
    const gif = writer.finish();
    expect(gif.type).toBe('image/gif');
    const bytes = new Uint8Array(await gif.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe('GIF89a');
    // Each frame starts with an image descriptor (0x2c); two frames, two descriptors at least.
    expect(bytes.filter((byte) => byte === 0x2c).length).toBeGreaterThanOrEqual(2);
  });
});
