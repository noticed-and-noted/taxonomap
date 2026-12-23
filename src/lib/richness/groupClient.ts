/** The page's side of the worker that loads a species group's hexes. */
import type { GroupHexes, GroupView } from './groupHexes';
import type { HexReply, HexRequest } from './groupHexes.worker';
import type { GroupIndex } from './groupMaps';

/** What happens to an answer. */
export interface GroupListener {
  onHexes: (hexes: GroupHexes, view: GroupView) => void;
  onFail: () => void;
}

/** Asks the worker for hexes. */
export interface GroupClient {
  /** Asks for a view, unless it is the one last asked for. Returns whether it asked. */
  ask: (view: GroupView) => boolean;
  stop: () => void;
}

/** Opens a worker on the baked maps. Only the newest request is answered. */
export function openGroups(
  worker: Pick<Worker, 'onmessage' | 'postMessage' | 'terminate'>,
  index: GroupIndex,
  { onHexes, onFail }: GroupListener,
): GroupClient {
  let latest = 0;
  let asked: GroupView | undefined;

  worker.onmessage = ({ data: { id, hexes } }: MessageEvent<HexReply>) => {
    if (id !== latest || !asked) return;
    if (hexes) return onHexes(hexes, asked);
    // Forgotten, so that the next move asks again.
    asked = undefined;
    onFail();
  };

  return {
    ask(view) {
      if (asked && JSON.stringify(asked) === JSON.stringify(view)) return false;
      asked = view;
      worker.postMessage({ id: ++latest, index, view } satisfies HexRequest);
      return true;
    },
    stop: () => worker.terminate(),
  };
}
