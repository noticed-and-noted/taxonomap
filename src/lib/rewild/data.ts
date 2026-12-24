/** Loads the baked species of a valley (public/data/rewild, written by scripts/rewild.ts). */
import type { ValleyId, Wildlife } from './types';

const loads = new Map<ValleyId, Promise<Wildlife>>();

async function fetchWildlife(id: ValleyId): Promise<Wildlife> {
  const response = await fetch(`/data/rewild/${id}.json`);
  if (!response.ok) throw new Error(`The species of ${id} didn't load (${response.status})`);
  return (await response.json()) as Wildlife;
}

/** A valley's species, fetched once; a failed load can be tried again. */
export function loadWildlife(id: ValleyId): Promise<Wildlife> {
  const pending =
    loads.get(id) ??
    fetchWildlife(id).catch((error: unknown) => {
      loads.delete(id);
      throw error;
    });
  loads.set(id, pending);
  return pending;
}
