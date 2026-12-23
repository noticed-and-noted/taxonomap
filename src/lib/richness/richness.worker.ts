/** The richness prototype's worker: loads a grid when it starts, then answers filters over it. */
import wasmUrl from './one_pass.wasm?url';
import { createEstimator } from './estimator';
import { createGridSession, type GridAnswer, type GridQuery } from './gridSession';
import { centresOf, neighboursOf, shapesOf, type HexShapes } from './hexShapes';
import { readMonthlyCounts } from './monthlyCounts';

/** Asks the worker to load a grid's file, or to answer a filter. */
export type WorkerRequest = { kind: 'load'; url: string; speciesCount: number } | ({ kind: 'query' } & GridQuery);

/** The grid is ready, a filter's answer, or that the grid can't be loaded. */
export type WorkerReply =
  { kind: 'loaded'; cells: string[]; shapes: HexShapes } | ({ kind: 'answer' } & GridAnswer) | { kind: 'failed' };

/** What a worker's global scope offers; TypeScript's DOM types describe a page's. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => Promise<void>) | null;
  postMessage: (reply: WorkerReply, transfer?: Transferable[]) => void;
}

const scope = globalThis as unknown as WorkerScope;
let answerQuery: ((query: GridQuery) => Promise<void>) | undefined;

/** A turn of the event loop, without the few milliseconds nested timers wait. */
function pause(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.arrayBuffer();
}

/** Loads a grid and tells the page how to draw it. */
async function load(url: string, speciesCount: number): Promise<void> {
  const [file, wasm] = await Promise.all([fetchBytes(url), fetchBytes(wasmUrl)]);
  const counts = await readMonthlyCounts(file);
  const { cells, species } = counts;
  const estimator = await createEstimator(wasm, { cells: cells.length, pairs: species.length, species: speciesCount });
  answerQuery = createGridSession({
    counts,
    near: neighboursOf(cells),
    centres: centresOf(cells),
    estimator,
    pause,
    onAnswer: (answer) => {
      scope.postMessage({ kind: 'answer', ...answer }, [answer.values.buffer, answer.found.buffer]);
    },
  });
  const shapes = shapesOf(cells);
  const transfer = [shapes.corners.buffer, shapes.owners.buffer, shapes.triangles.buffer];
  scope.postMessage({ kind: 'loaded', cells, shapes }, transfer);
}

scope.onmessage = async ({ data }) => {
  try {
    if (data.kind === 'load') await load(data.url, data.speciesCount);
    else await answerQuery?.(data);
  } catch {
    // The page says the map couldn't load; what went wrong is of no use to its reader.
    scope.postMessage({ kind: 'failed' });
  }
};
