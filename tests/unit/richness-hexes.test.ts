/** Loading a species group's hexes: the files, the worker around them, and the page's side of it. */
import { openGroups } from '~/lib/richness/groupClient';
import { hexIndex, loadGroupHexes, type GroupHexes, type GroupView } from '~/lib/richness/groupHexes';
import type { HexReply, HexRequest } from '~/lib/richness/groupHexes.worker';
import { INDEX, packFile } from './helpers/group-maps';

const HEX = { place: 5, richness: 40, found: 30, records: 0, coverage: 201, firmness: 3 };
const BARE = { ...HEX, place: 8, richness: 0, found: 2, firmness: 0 };
const VIEW: GroupView = { group: 3, level: 5, tiles: [12, 13, 14] };

function serve(status = 200) {
  const files: Record<string, Buffer> = {
    '/richness/v1/5/12-0.bin': packFile({ 3: [HEX] }),
    '/richness/v1/5/13-0.bin': packFile({ 0: [HEX], 3: [HEX, BARE] }),
  };
  vi.stubGlobal('fetch', async (path: string) => new Response(Uint8Array.from(files[path]!), { status }));
}

beforeEach(() => serve());
afterEach(() => vi.unstubAllGlobals());

describe('loadGroupHexes', () => {
  it('joins the hexes of every tile that has the group', async () => {
    const { places, shapes, values, found } = await loadGroupHexes(INDEX, VIEW);
    expect([...places]).toEqual([12 * 2900 + 5, 13 * 2900 + 5, 13 * 2900 + 8]);
    expect([...found]).toEqual([30, 30, 2]);
    expect([...values.slice(4)]).toEqual([40, 3, 1, 0, -1, 0, 1, 0]);
    expect(new Set(shapes.owners)).toEqual(new Set([0, 1, 2]));
  });

  it('is empty where a file lacks the group', async () => {
    const { places } = await loadGroupHexes(INDEX, { ...VIEW, group: 5 });
    expect(places).toHaveLength(0);
  });

  it('fails when a file can’t be read', async () => {
    serve(500);
    await expect(loadGroupHexes(INDEX, VIEW)).rejects.toThrow('answered 500');
  });
});

it('finds a hex by its place', () => {
  const places = Uint32Array.of(3, 8, 9, 40);
  expect([3, 9, 40].map((place) => hexIndex(places, place))).toEqual([0, 2, 3]);
  expect([1, 10, 41].map((place) => hexIndex(places, place))).toEqual([-1, -1, -1]);
});

describe('the worker', () => {
  async function ask(): Promise<HexReply> {
    const post = vi.fn();
    vi.stubGlobal('postMessage', post);
    vi.resetModules();
    await import('~/lib/richness/groupHexes.worker');
    const scope = globalThis as unknown as { onmessage: (event: { data: HexRequest }) => Promise<void> };
    await scope.onmessage({ data: { id: 7, index: INDEX, view: VIEW } });
    return post.mock.calls[0]![0] as HexReply;
  }

  it('answers with the hexes', async () => {
    const { id, hexes } = await ask();
    expect(id).toBe(7);
    expect(hexes?.places).toHaveLength(3);
  });

  it('answers without them when they can’t be loaded', async () => {
    serve(404);
    expect(await ask()).toEqual({ id: 7 });
  });
});

describe('openGroups', () => {
  const HEXES = { places: new Uint32Array() } as unknown as GroupHexes;

  function setUp() {
    const worker = { onmessage: null as Worker['onmessage'], postMessage: vi.fn(), terminate: vi.fn() };
    const listener = { onHexes: vi.fn(), onFail: vi.fn() };
    const client = openGroups(worker, INDEX, listener);
    const reply = (data: HexReply) => worker.onmessage!.call(worker as unknown as Worker, { data } as MessageEvent);
    return { client, listener, reply, worker };
  }

  it('passes on only the newest answer', () => {
    const { client, listener, reply } = setUp();
    client.ask(VIEW);
    client.ask({ ...VIEW, group: 0 });
    reply({ id: 1, hexes: HEXES });
    expect(listener.onHexes).not.toHaveBeenCalled();
    reply({ id: 2, hexes: HEXES });
    expect(listener.onHexes).toHaveBeenCalledWith(HEXES, { ...VIEW, group: 0 });
  });

  it('asks once for the same view, and again after a failure', () => {
    const { client, listener, reply, worker } = setUp();
    expect(client.ask(VIEW)).toBe(true);
    expect(client.ask({ ...VIEW })).toBe(false);
    reply({ id: 1 });
    expect(listener.onFail).toHaveBeenCalledOnce();
    expect(client.ask(VIEW)).toBe(true);
    client.stop();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
