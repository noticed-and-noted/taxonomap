/** The page's side of a richness grid: one filter at a time, then the newest. */
import { openGrid } from '~/lib/richness/gridClient';
import type { GridBox } from '~/lib/richness/gridSession';
import type { WorkerReply } from '~/lib/richness/richness.worker';

const BOX: GridBox = { west: 0, south: 0, east: 1, north: 1 };
const inMonth = (month: number) => ({ firstSpecies: 0, lastSpecies: 9, months: 1 << month });

function setUp() {
  const worker = { onmessage: null as Worker['onmessage'], postMessage: vi.fn(), terminate: vi.fn() };
  const listener = { onLoad: vi.fn(), onAnswer: vi.fn(), onFail: vi.fn() };
  const client = openGrid(worker, '/grid.bin', 10, listener);
  const reply = (data: Partial<WorkerReply>) =>
    worker.onmessage!.call(worker as unknown as Worker, { data } as MessageEvent);
  const queries = () =>
    worker.postMessage.mock.calls.map(([request]) => request).filter((request) => request.kind === 'query');
  return { client, listener, queries, reply, worker };
}

describe('openGrid', () => {
  it('loads the grid, then asks what was wanted meanwhile', () => {
    const { client, listener, queries, reply, worker } = setUp();
    expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'load', url: '/grid.bin', speciesCount: 10 });
    client.ask(inMonth(5), BOX);
    expect(queries()).toEqual([]);
    reply({ kind: 'loaded' });
    expect(listener.onLoad).toHaveBeenCalledOnce();
    expect(queries()).toEqual([{ kind: 'query', id: 1, filter: inMonth(5), box: BOX }]);
  });

  it('finishes the running filter, then skips to the newest', () => {
    const { client, listener, queries, reply } = setUp();
    reply({ kind: 'loaded' });
    [1, 2, 3].forEach((month) => client.ask(inMonth(month), BOX));
    reply({ kind: 'answer', id: 1 });
    expect(listener.onAnswer).toHaveBeenCalledWith({ kind: 'answer', id: 1 }, inMonth(1));
    expect(queries().map(({ filter }) => filter)).toEqual([inMonth(1), inMonth(3)]);
    // The rest of the first grid, answered late.
    reply({ kind: 'answer', id: 1 });
    expect(listener.onAnswer).toHaveBeenCalledOnce();
  });

  it('asks nothing for the filter it already has', () => {
    const { client, queries, reply } = setUp();
    reply({ kind: 'loaded' });
    client.ask(inMonth(5), BOX);
    reply({ kind: 'answer', id: 1 });
    client.ask(inMonth(5), BOX);
    expect(queries()).toHaveLength(1);
  });

  it('passes on a failure, and stops', () => {
    const { client, listener, reply, worker } = setUp();
    reply({ kind: 'failed' });
    expect(listener.onFail).toHaveBeenCalledOnce();
    client.stop();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
