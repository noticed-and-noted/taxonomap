/** Loads and unpacks a species group's hexes away from the page, which stays quick to pan and zoom. */
import { loadGroupHexes, type GroupHexes, type GroupView } from './groupHexes';
import type { GroupIndex } from './groupMaps';

/** What the page asks for. */
export interface HexRequest {
  id: number;
  index: GroupIndex;
  view: GroupView;
}

/** The hexes, or none when they couldn't be loaded. */
export interface HexReply {
  id: number;
  hexes?: GroupHexes;
}

globalThis.onmessage = async ({ data: { id, index, view } }: MessageEvent<HexRequest>) => {
  // The page says what went wrong in its own words; a missing file and a lost connection read the same there.
  const hexes = await loadGroupHexes(index, view).catch(() => undefined);
  const moved = hexes && [
    hexes.places.buffer,
    hexes.values.buffer,
    hexes.found.buffer,
    ...Object.values(hexes.shapes).map(bufferOf),
  ];
  postMessage({ id, ...(hexes && { hexes }) } satisfies HexReply, { transfer: moved ?? [] });
};

function bufferOf(numbers: Float32Array | Uint32Array): ArrayBufferLike {
  return numbers.buffer;
}
