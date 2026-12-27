/** The dots' baked tiles: which files are asked for, and how a tile is read out of one. */
import { gzipSync } from 'node:zlib';

const INDEX = {
  format: 2,
  version: 'v1',
  snapshot: '2026-12-01',
  places: 3,
  records: 9,
  files: { 5: { 0: ['0-0'] }, 10: { 10: ['500-330', '501-331'] }, 12: { 10: ['500-330', '501-331'] } },
};
const encoder = new TextEncoder();

/** A file as `pack.py` writes it: how many tiles, the place and length of each, then the tiles. */
function fileOf(tiles: Record<number, string>): Uint8Array<ArrayBuffer> {
  const packed = Object.entries(tiles).map(([place, text]) => ({
    place: Number(place),
    bytes: new Uint8Array(gzipSync(encoder.encode(text))),
  }));
  const entries = packed.flatMap(({ place, bytes }) => [place, bytes.length]);
  const header = new Uint8Array(Uint32Array.from([packed.length, ...entries]).buffer);
  return new Uint8Array(Buffer.concat([header, ...packed.map(({ bytes }) => bytes)]));
}

const fetchFile = vi.fn<(path: string) => Promise<Response>>();
const askedFor = () => fetchFile.mock.calls.map(([path]) => path);

/** A page of its own, with nothing loaded yet. */
async function openPage(index: object = INDEX) {
  vi.resetModules();
  fetchFile.mockReset();
  fetchFile.mockImplementation(async (path) => {
    if (path === '/dots/index.json') return Response.json(index);
    if (path.startsWith('/dots/v1/12/')) return new Response(fileOf({ 2: 'other', 6: 'fine' }));
    // Zoom 5's one file covers the world: its tile is 15 across and 10 down of 32.
    return new Response(fileOf(path.startsWith('/dots/v1/5/') ? { [10 * 32 + 15]: 'wide' } : { 0: 'coarse' }));
  });
  vi.stubGlobal('fetch', fetchFile);
  const { answerDotTile, loadDotIndex } = await import('~/lib/map/dotTiles');
  const read = async (tile: string) => new TextDecoder().decode((await answerDotTile({ url: `dots://${tile}` })).data);
  return { loadDotIndex, read };
}

afterEach(() => vi.unstubAllGlobals());

it('answers empty tiles until the list of files is in', async () => {
  const { read } = await openPage();
  expect(await read('10/500/330')).toBe('');
  expect(fetchFile).not.toHaveBeenCalled();
});

it('reads a tile from its own file, and a fine one from the file it shares', async () => {
  const { loadDotIndex, read } = await openPage();
  expect(await loadDotIndex()).toEqual(INDEX);
  expect(await read('10/500/330')).toBe('coarse');
  expect(await read('5/15/10')).toBe('wide');
  // The bundle's seventh tile: row 1, column 2.
  expect(await read('12/2002/1321')).toBe('fine');
  expect(await read('12/2000/1320')).toBe('');
  expect(askedFor()).toEqual([
    '/dots/index.json',
    '/dots/v1/10/10/500-330.bin',
    '/dots/v1/10/10/501-331.bin',
    '/dots/v1/5/0/0-0.bin',
    '/dots/v1/12/10/500-330.bin',
  ]);
});

it('asks for nothing where there are no dots', async () => {
  const { loadDotIndex, read } = await openPage();
  await loadDotIndex();
  expect(await read('10/0/0')).toBe('');
  expect(askedFor()).toEqual(['/dots/index.json']);
});

it('drops the file unused the longest once it holds enough', async () => {
  const tiles = Array.from({ length: 257 }, (_unused, column) => `${column * 2}-0`);
  const { loadDotIndex, read } = await openPage({ ...INDEX, files: { 10: { 10: tiles } } });
  await loadDotIndex();
  for (const tile of tiles) await read(`10/${tile.replace('-', '/')}`);
  const before = askedFor().length;
  await read('10/512/0');
  expect(askedFor()).toHaveLength(before);
  await read('10/0/0');
  expect(askedFor()).toHaveLength(before + 1);
});

it('loads the tiles around one, and asks again for those that failed', async () => {
  const { loadDotIndex, read } = await openPage();
  await loadDotIndex();
  fetchFile.mockResolvedValueOnce(new Response(fileOf({ 0: 'coarse' })));
  fetchFile.mockRejectedValueOnce(new Error('offline'));
  await read('10/500/330');
  const before = askedFor().length;
  expect(await read('10/501/331')).toBe('coarse');
  expect(askedFor()).toHaveLength(before + 1);
});

it('asks again after a file or the list fails', async () => {
  const { loadDotIndex, read } = await openPage();
  fetchFile.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(loadDotIndex()).rejects.toThrow('index.json answered 503');
  await loadDotIndex();
  fetchFile.mockRejectedValueOnce(new Error('offline'));
  await expect(read('10/500/330')).rejects.toThrow('offline');
  expect(await read('10/500/330')).toBe('coarse');
});

it('refuses a format it can’t read', async () => {
  const { loadDotIndex } = await openPage({ ...INDEX, format: 3 });
  await expect(loadDotIndex()).rejects.toThrow('format 3 is not supported');
});
