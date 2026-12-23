/** The page's side of a grid's worker: asks it one filter at a time and keeps the newest answer. */
import type { GridAnswer, GridBox } from './gridSession';
import type { HexShapes } from './hexShapes';
import type { CountFilter } from './monthlyCounts';
import type { WorkerReply, WorkerRequest } from './richness.worker';

/** A grid once loaded: its cells' H3 ids and how to draw them. */
export interface LoadedGrid {
  cells: string[];
  shapes: HexShapes;
}

/** What the page hears of a grid. */
export interface GridListener {
  onLoad: (grid: LoadedGrid) => void;
  /** An answer, and the filter it is for. */
  onAnswer: (answer: GridAnswer, filter: CountFilter) => void;
  onFail: () => void;
}

/** Asks a grid's worker for filters. */
export interface GridClient {
  /** Asks for a filter: straight away, or once the one being answered is in. */
  ask: (filter: CountFilter, box: GridBox) => void;
  stop: () => void;
}

const isSameFilter = (left: CountFilter, right: CountFilter | undefined) =>
  left.firstSpecies === right?.firstSpecies && left.lastSpecies === right.lastSpecies && left.months === right.months;

/**
 * Loads a grid in its own worker.
 * @param worker A new richness.worker.ts.
 * @param url The grid's packed file.
 * @param speciesCount One more than its largest species number.
 */
export function openGrid(
  worker: Pick<Worker, 'onmessage' | 'postMessage' | 'terminate'>,
  url: string,
  speciesCount: number,
  listener: GridListener,
): GridClient {
  let asked: { id: number; filter: CountFilter } | undefined;
  let waiting: { filter: CountFilter; box: GridBox } | undefined;
  let isLoaded = false;
  let isBusy = false;

  function askNext() {
    if (!waiting || isBusy || !isLoaded) return;
    const { filter, box } = waiting;
    waiting = undefined;
    if (isSameFilter(filter, asked?.filter)) return;
    asked = { id: (asked?.id ?? 0) + 1, filter };
    isBusy = true;
    worker.postMessage({ kind: 'query', ...asked, box } satisfies WorkerRequest);
  }

  function onReply(reply: WorkerReply) {
    if (reply.kind === 'failed') return listener.onFail();
    if (reply.kind === 'loaded') {
      isLoaded = true;
      listener.onLoad(reply);
    } else if (asked && reply.id === asked.id) {
      isBusy = false;
      listener.onAnswer(reply, asked.filter);
    }
    askNext();
  }

  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => onReply(data);
  worker.postMessage({ kind: 'load', url, speciesCount } satisfies WorkerRequest);
  return {
    // Dropping the running filter for each new one would leave a dragged slider with no answer until it stops.
    ask: (filter, box) => {
      waiting = { filter, box };
      askNext();
    },
    stop: () => worker.terminate(),
  };
}
