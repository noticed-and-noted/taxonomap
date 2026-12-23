/**
 * Hexes as plain numbers. A place counts through a resolution's H3 cells in order: 122 base cells, each split into 7
 * again and again, so a place divided by 7 is its parent's. `scripts/richness/hexes.py` numbers them the same way.
 */
const CHILDREN = 7;
const DIGIT_BITS = 3;
const FINEST_RESOLUTION = 15;
const BASE_CELL_SHIFT = 45n;
const BASE_CELL_MASK = 127n;
const DIGIT_MASK = 7n;
const RESOLUTION_SHIFT = 52n;
/** Marks an index as a cell, rather than an edge or a corner. */
const CELL_MODE = 1n << 59n;

/** The H3 cell at a place. */
export function cellAt(place: number, resolution: number): string {
  let rest = place;
  // The digits below the cell's own resolution are all ones.
  let index = (1n << BigInt((FINEST_RESOLUTION - resolution) * DIGIT_BITS)) - 1n;
  for (let step = resolution; step > 0; step--) {
    index |= BigInt(rest % CHILDREN) << BigInt((FINEST_RESOLUTION - step) * DIGIT_BITS);
    rest = Math.floor(rest / CHILDREN);
  }
  return (index | (BigInt(rest) << BASE_CELL_SHIFT) | (BigInt(resolution) << RESOLUTION_SHIFT) | CELL_MODE).toString(
    16,
  );
}

/** The place of an H3 cell: the reverse of `cellAt`. */
export function placeOf(cell: string, resolution: number): number {
  const index = BigInt(`0x${cell}`);
  let place = Number((index >> BASE_CELL_SHIFT) & BASE_CELL_MASK);
  for (let step = 1; step <= resolution; step++) {
    const digit = Number((index >> BigInt((FINEST_RESOLUTION - step) * DIGIT_BITS)) & DIGIT_MASK);
    place = place * CHILDREN + digit;
  }
  return place;
}
