/** Packs small grids the way `public/prototype/richness` holds them. */
import { gzipSync } from 'node:zlib';

/** One species' records in one cell: a code for each month that has any (see monthlyCounts.ts). */
export interface PackedSpecies {
  species: number;
  /** Code by month; 0 for no month given. */
  months: Record<number, number>;
}

/** Gzips a grid of cells, each with its species in rising order. */
export function packGrid(grid: Record<string, PackedSpecies[]>): ArrayBuffer {
  const cells = Object.keys(grid);
  const lists = Object.values(grid);
  const pairs = lists.flatMap((list) =>
    list.map((pair, index) => ({ ...pair, step: pair.species - (list[index - 1]?.species ?? 0) })),
  );
  const codes = pairs.flatMap(({ months }) => Object.values(months));
  const bits = pairs.map(({ months }) => Object.keys(months).reduce((sum, month) => sum + 2 ** Number(month), 0));
  const parts = [
    new Uint32Array([cells.length, pairs.length, codes.length, 0]),
    BigUint64Array.from(cells, (cell) => BigInt(`0x${cell}`)),
    Uint16Array.from(lists, (list) => list.length),
    Uint16Array.from(pairs, ({ step }) => step),
    Uint16Array.from(bits),
    Uint8Array.from(codes),
  ];
  const zipped = gzipSync(Buffer.concat(parts.map((part) => Buffer.from(part.buffer))));
  return Uint8Array.from(zipped).buffer;
}
