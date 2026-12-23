/** The richness worker: loading a grid, answering a filter, and saying when it can't. */
import { readFileSync } from 'node:fs';
import { gridDisk, latLngToCell } from 'h3-js';
import type { WorkerReply, WorkerRequest } from '~/lib/richness/richness.worker';
import { packGrid } from './helpers/monthly-counts';

const CELLS = gridDisk(latLngToCell(51.5, 0, 3), 1);
const SPECIES = Array.from({ length: 10 }, (_unused, species) => ({ species, months: { 5: 1 + (species % 3) } }));
const GRID = packGrid(Object.fromEntries(CELLS.map((cell) => [cell, SPECIES])));
const QUERY = {
  kind: 'query',
  id: 1,
  filter: { firstSpecies: 0, lastSpecies: 9, months: 1 << 5 },
  box: { west: -180, south: -90, east: 180, north: 90 },
} as const satisfies WorkerRequest;

const scope = globalThis as unknown as {
  onmessage: (event: { data: WorkerRequest }) => Promise<void>;
  postMessage?: unknown;
};

/** Imports a fresh worker, whose replies are collected. */
async function startWorker(gridStatus = 200) {
  const replies: WorkerReply[] = [];
  vi.stubGlobal('postMessage', (reply: WorkerReply) => replies.push(reply));
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/grid.bin') return new Response(GRID, { status: gridStatus });
    return new Response(readFileSync('src/lib/richness/one_pass.wasm'));
  });
  vi.resetModules();
  await import('~/lib/richness/richness.worker');
  const send = (data: WorkerRequest) => scope.onmessage({ data });
  return { replies, send };
}

afterEach(() => vi.unstubAllGlobals());

describe('richness worker', () => {
  it('loads a grid, then answers a filter over it', async () => {
    const { replies, send } = await startWorker();
    await send(QUERY);
    expect(replies).toEqual([]);

    await send({ kind: 'load', url: '/grid.bin', speciesCount: 10 });
    await send(QUERY);
    expect(replies.map(({ kind }) => kind)).toEqual(['loaded', 'answer']);
    const [loaded, answer] = replies;
    expect(loaded).toMatchObject({ cells: CELLS });
    expect(answer).toMatchObject({ id: 1, isWhole: true, found: new Uint32Array(CELLS.length).fill(10) });
  });

  it('says so when the grid can’t be loaded', async () => {
    const { replies, send } = await startWorker(404);
    await send({ kind: 'load', url: '/grid.bin', speciesCount: 10 });
    expect(replies).toEqual([{ kind: 'failed' }]);
  });
});
