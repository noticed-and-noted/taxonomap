import { $mapUnsupported, $viewCheck } from '~/stores/map-messages';

/** Longest wait for the map: a slow or failed tile must not hold the callback back for good. */
export const MAX_MAP_WAIT_MS = 10_000;

/**
 * Runs `callback` once the map has drawn its first view, so downloads that can wait never compete with it.
 * @returns Cancels the wait.
 */
export function afterMapDrawn(callback: () => void): () => void {
  const stops: (() => void)[] = [];
  const cancel = () => stops.forEach((stop) => stop());

  const run = () => {
    cancel();
    callback();
  };

  const timer = setTimeout(run, MAX_MAP_WAIT_MS);
  stops.push(() => clearTimeout(timer), $viewCheck.listen(run), $mapUnsupported.listen(run));
  return cancel;
}
