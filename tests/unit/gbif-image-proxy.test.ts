/** The Pages Function serving GBIF's cached photos from our own domain, for the share image's canvas. */
import { onRequestGet } from '../../functions/gbif-image/[[path]]';

const PHOTO_PATH = ['800x', 'occurrence', '5110288724', 'media', '4ea736403dd238975f0df7b5f4955df6'];

const upstream = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', upstream));
afterEach(() => {
  vi.unstubAllGlobals();
  upstream.mockReset();
});

describe('the GBIF image proxy', () => {
  it("passes a cached photo on from GBIF's image cache, kept for a month", async () => {
    upstream.mockResolvedValue(new Response('jpeg bytes', { headers: { 'Content-Type': 'image/jpeg' } }));
    const response = await onRequestGet({ params: { path: PHOTO_PATH } });
    expect(upstream).toHaveBeenCalledWith(`https://api.gbif.org/v1/image/cache/${PHOTO_PATH.join('/')}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=2592000');
    expect(await response.text()).toBe('jpeg bytes');
  });

  it('fetches nothing for a path that is not a cached photo', async () => {
    const notPhotos: (string | string[])[] = [
      'v1/occurrence/search',
      [...PHOTO_PATH.slice(0, 4), '..%2F..%2Fspecies'],
      ['x'],
    ];
    for (const path of notPhotos) expect((await onRequestGet({ params: { path } })).status).toBe(404);
    expect((await onRequestGet({ params: {} })).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("says 404 when GBIF has no such photo, and 502 when it fails or sends something that isn't an image", async () => {
    upstream.mockResolvedValueOnce(new Response('', { status: 404 }));
    expect((await onRequestGet({ params: { path: PHOTO_PATH } })).status).toBe(404);
    upstream.mockResolvedValueOnce(new Response('', { status: 503 }));
    expect((await onRequestGet({ params: { path: PHOTO_PATH } })).status).toBe(502);
    upstream.mockResolvedValueOnce(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
    expect((await onRequestGet({ params: { path: PHOTO_PATH } })).status).toBe(502);
    upstream.mockRejectedValueOnce(new TypeError('unreachable'));
    expect((await onRequestGet({ params: { path: PHOTO_PATH } })).status).toBe(502);
    upstream.mockResolvedValueOnce(new Response(null));
    expect((await onRequestGet({ params: { path: PHOTO_PATH } })).status).toBe(502);
  });
});
