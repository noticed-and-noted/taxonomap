/**
 * Tile decoding off the main thread: the worker's handler, and the main-thread
 * side that sends it tiles, falls back without workers, and recovers when the
 * worker breaks. The worker is replaced by one that answers in-process.
 */
import type { DecodeRequest, WorkerRequest } from '~/lib/map/hexWorker';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { HexTile, type PackedHexes } from '~/lib/map/hexTile';
import type { EncodedTile, EncodeOrder } from '~/lib/map/hexTileEncoder';
import { decodeHexes, HEX_TILE_LAYER } from '~/lib/map/occGrid';
import { hexAt, mvt } from './helpers/tiles';

const TILE = { x: 1, y: 1 };
const LEVEL = 1;
const tileBytes = () => mvt([{ ring: hexAt(2048, 2048), total: 8 }]);
/** GBIF counts each record twice in its hex tiles. */
const RECORDS = 4;
const PART = { key: 'kept', baselineKey: null, dx: 0, dy: 0 };
const ORDER: EncodeOrder = { zoom: LEVEL, tile: TILE, level: LEVEL, parts: [PART], hiddenIds: [] };

/** The properties of the cells in a built map tile. */
function cellsIn(bytes: ArrayBuffer) {
  const layer = new VectorTile(new PbfReader(bytes)).layers[HEX_TILE_LAYER]!;
  return Array.from({ length: layer.length }, (_unused, index) => layer.feature(index).properties);
}

const garbage = () => new Uint8Array([0xff, 0xff, 0xff]).buffer;

/** Loads the worker module with a fake worker global, returning what it posted. */
async function loadWorker() {
  const posted: unknown[] = [];
  let listener: ((event: MessageEvent<WorkerRequest>) => void) | undefined;
  vi.stubGlobal('self', {
    addEventListener: (_type: string, handler: typeof listener) => (listener = handler),
    postMessage: (message: unknown) => posted.push(message),
  });
  const module = await import('~/lib/map/hexWorker');
  return {
    module,
    posted,
    send: (request: WorkerRequest) => listener!({ data: request } as MessageEvent),
  };
}

/** A Worker stand-in that answers in-process on the next tick (not at all when `decode` gives null), recording what it was sent. */
function fakeWorkers(decode: (request: DecodeRequest) => unknown) {
  const made: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    sent: { request: DecodeRequest; transfer: unknown[] }[] = [];
    terminated = false;
    constructor() {
      super();
      made.push(this);
    }
    postMessage(request: DecodeRequest, transfer: unknown[]) {
      this.sent.push({ request, transfer });
      const answer = decode(request);
      if (answer !== null) setImmediate(() => this.dispatchEvent(new MessageEvent('message', { data: answer })));
    }
    terminate() {
      this.terminated = true;
    }
  }
  vi.stubGlobal('Worker', FakeWorker);
  return made;
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('hex worker', () => {
  it('posts each tile’s hexes, none for an empty tile, and no hexes for bytes that are not a tile', async () => {
    const { posted, send } = await loadWorker();
    send({ id: 1, data: tileBytes(), tile: TILE, level: LEVEL });
    send({ id: 2, data: new ArrayBuffer(0), tile: TILE, level: LEVEL });
    send({ id: 3, data: garbage(), tile: TILE, level: LEVEL });
    const expected = await decodeHexes(tileBytes(), TILE, LEVEL);
    expect(posted).toEqual([{ id: 1, hexes: expected }, { id: 2, hexes: [] }, { id: 3 }]);
  });

  it('reads where the records are in a world tile, and nothing from bytes that are not a tile', async () => {
    const { posted, send } = await loadWorker();
    send({ id: 1, world: tileBytes() });
    send({ id: 2, world: garbage() });
    const [read, failed] = posted as { recorded?: Uint8Array }[];
    expect(read!.recorded!.reduce((sum, cell) => sum + cell, 0)).toBe(1);
    expect(failed).toEqual({ id: 2 });
  });

  it('reads a tile’s dots, and nothing from bytes that are not a tile', async () => {
    const { posted, send } = await loadWorker();
    send({ id: 1, dotTile: tileBytes() });
    send({ id: 2, dotTile: garbage() });
    expect(posted).toEqual([{ id: 1, dots: new Float32Array() }, { id: 2 }]);
  });

  it('keeps a tile’s hexes to build map tiles from', async () => {
    const { posted, send } = await loadWorker();
    send({ id: 1, data: tileBytes(), tile: TILE, level: LEVEL, isPacked: true, storeKey: 'kept' });
    send({ id: 2, order: { ...ORDER, parts: [PART, { ...PART, key: 'lost', dx: 1 }] } });
    const [decoded, built] = posted as { packed: PackedHexes; encoded: EncodedTile }[];
    expect(new HexTile(decoded!.packed).hexes()).toEqual(await decodeHexes(tileBytes(), TILE, LEVEL));
    expect(built!.encoded.missing).toEqual(['lost']);
    expect(cellsIn(built!.encoded.bytes)).toEqual([{ level: LEVEL, total: RECORDS }]);
  });
});

describe('decodeOffThread', () => {
  it('decodes on the main thread where there are no workers', async () => {
    const { decodeOffThread } = await import('~/lib/map/hexDecoder');
    expect(await decodeOffThread(tileBytes(), TILE, LEVEL)).toEqual(await decodeHexes(tileBytes(), TILE, LEVEL));
  });

  it('hands tiles to one worker, transferring their bytes, and fails a tile that does not decode', async () => {
    const { module } = await loadWorker();
    const made = fakeWorkers(module.decodeRequest);
    const { decodeOffThread } = await import('~/lib/map/hexDecoder');
    const bytes = tileBytes();
    const [hexes] = await Promise.all([
      decodeOffThread(bytes, TILE, LEVEL),
      expect(decodeOffThread(garbage(), TILE, LEVEL)).rejects.toThrow('did not decode'),
    ]);
    expect(hexes).toEqual(await decodeHexes(tileBytes(), TILE, LEVEL));
    expect(made).toHaveLength(1);
    expect(made[0]!.sent[0]!.transfer).toEqual([bytes]);
  });

  it('uses the worker warmed up before the first tile', async () => {
    const { module } = await loadWorker();
    const made = fakeWorkers(module.decodeRequest);
    const { decodeOffThread, warmHexDecoder } = await import('~/lib/map/hexDecoder');
    warmHexDecoder();
    expect(made).toHaveLength(1);
    await decodeOffThread(tileBytes(), TILE, LEVEL);
    expect(made).toHaveLength(1);
  });

  it('fails what a broken worker held, then decodes on the main thread', async () => {
    const made = fakeWorkers(() => null);
    const { decodeOffThread } = await import('~/lib/map/hexDecoder');
    const waiting = decodeOffThread(tileBytes(), TILE, LEVEL);
    made[0]!.dispatchEvent(new Event('error'));
    await expect(waiting).rejects.toThrow('decoder failed');
    expect(made[0]!.terminated).toBe(true);
    expect(await decodeOffThread(tileBytes(), TILE, LEVEL)).toEqual(await decodeHexes(tileBytes(), TILE, LEVEL));
    expect(made).toHaveLength(1);
  });
});

describe('decodeTile and encodeOffThread', () => {
  it('decodes a tile and builds a map tile from it on the main thread where there are no workers', async () => {
    const { decodeTile, encodeOffThread } = await import('~/lib/map/hexDecoder');
    const tile = await decodeTile(tileBytes(), TILE, LEVEL, 'kept');
    expect(tile.hexes()).toEqual(await decodeHexes(tileBytes(), TILE, LEVEL));
    const built = await encodeOffThread(ORDER);
    expect(built.missing).toEqual([]);
    expect(cellsIn(built.bytes)).toEqual([{ level: LEVEL, total: RECORDS }]);
  });

  it('asks the worker for both, handing over only the bytes to decode', async () => {
    const { module } = await loadWorker();
    const encoded = { bytes: new ArrayBuffer(0), missing: ['kept'] };
    const made = fakeWorkers((request) =>
      'order' in request ? { id: (request as { id: number }).id, encoded } : module.decodeRequest(request),
    );
    const { decodeTile, encodeOffThread } = await import('~/lib/map/hexDecoder');
    const bytes = tileBytes();
    expect((await decodeTile(bytes, TILE, LEVEL, 'kept')).size).toBe(1);
    expect(await encodeOffThread(ORDER)).toBe(encoded);
    expect(made[0]!.sent.map(({ transfer }) => transfer)).toEqual([[bytes], []]);
  });
});

describe('decodeWorldTile', () => {
  it('reads it on the main thread where there are no workers, and on the worker otherwise', async () => {
    const { decodeWorldTile } = await import('~/lib/map/hexDecoder');
    const read = await decodeWorldTile(tileBytes());
    expect(read.reduce((sum, cell) => sum + cell, 0)).toBe(1);

    vi.resetModules();
    const made = fakeWorkers((request) => ({ id: request.id, recorded: read }));
    const onWorker = await import('~/lib/map/hexDecoder');
    const bytes = tileBytes();
    expect(await onWorker.decodeWorldTile(bytes)).toBe(read);
    expect(made[0]!.sent[0]!.transfer).toEqual([bytes]);
  });
});

describe('decodeDotTile', () => {
  it('reads it on the main thread where there are no workers, and on the worker otherwise', async () => {
    const { decodeDotTile } = await import('~/lib/map/hexDecoder');
    const read = await decodeDotTile(tileBytes());
    expect(read).toHaveLength(0);

    vi.resetModules();
    const made = fakeWorkers((request) => ({ id: request.id, dots: read }));
    const onWorker = await import('~/lib/map/hexDecoder');
    const bytes = tileBytes();
    expect(await onWorker.decodeDotTile(bytes)).toBe(read);
    expect(made[0]!.sent[0]!.transfer).toEqual([bytes]);
  });
});
