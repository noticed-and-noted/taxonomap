/** Packs small richness maps the way `scripts/richness/bake.py` writes them. */
import { deflateSync } from 'node:zlib';
import type { GroupIndex, GroupTable } from '~/lib/richness/groupMaps';

/** One hex, as `bake.py` codes it. */
export interface PackedHex {
  /** Its place in its tile. */
  place: number;
  richness: number;
  found: number;
  /** 13 × the natural logarithm of its records. */
  records: number;
  /** 1 + 200 × its coverage, or 0. */
  coverage: number;
  firmness: number;
}

function packBlock(hexes: readonly PackedHex[]): Buffer {
  const steps = hexes.map(({ place }, index) => place - (hexes[index - 1]?.place ?? 0));
  const columns = [
    Uint32Array.of(hexes.length),
    Uint32Array.from(steps),
    Uint16Array.from(hexes, ({ richness }) => richness),
    Uint16Array.from(hexes, ({ found }) => found),
    Uint8Array.from(hexes, ({ records }) => records),
    Uint8Array.from(hexes, ({ coverage }) => coverage),
    Uint8Array.from(hexes, ({ firmness }) => firmness),
  ];
  return deflateSync(Buffer.concat(columns.map((column) => Buffer.from(column.buffer))));
}

/** One file, with some groups' hexes. */
export function packFile(groups: Record<number, PackedHex[]>): Buffer {
  const blocks = Object.entries(groups).map(([group, hexes]) => ({ group: Number(group), block: packBlock(hexes) }));
  const directory = [blocks.length, ...blocks.flatMap(({ group, block }) => [group, block.length])];
  return Buffer.concat([Buffer.from(Uint32Array.from(directory).buffer), ...blocks.map(({ block }) => block)]);
}

/** Life with birds, which hold tits, and beetles: enough of a tree to search. */
export const GROUPS: GroupTable = {
  ranks: ['life', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus'],
  names: ['Life', 'Animalia', 'Coleoptera', 'Aves', 'Strigiformes', 'Paridae', 'Parus'],
  rankOf: [0, 1, 4, 3, 4, 5, 6],
  parents: [-1, 0, 1, 1, 3, 3, 5],
  species: [90, 80, 20, 60, 12, 14, 8],
  peaks: [400, 300, 50, 200, 9, 12, 7],
};

/** The files the unit tests ask for. */
export const INDEX: GroupIndex = {
  format: 3,
  version: 'v1',
  snapshot: '2026-12-01',
  main: { Life: 0, Aves: 3 },
  files: { 2: { 0: [0, 3] }, 3: { 0: [0] }, 4: { 0: [0] }, 5: { 12: [3], 13: [0] }, 6: {} },
};
