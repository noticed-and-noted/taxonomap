/** The Open Graph card of Real or Ridiculous, and the page's endpoint for it. */
const RENDER_TIMEOUT_MS = 20_000;

describe('/og/real-or-ridiculous.png', () => {
  it(
    'is a 1200 × 630 PNG',
    async () => {
      const { GET } = await import('~/pages/og/real-or-ridiculous.png');
      const response = await GET({} as Parameters<typeof GET>[0]);
      expect(response.headers.get('content-type')).toBe('image/png');
      const png = Buffer.from(await response.arrayBuffer());
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    },
    RENDER_TIMEOUT_MS,
  );
});
