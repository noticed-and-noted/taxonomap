/**
 * Hexes as plain numbers. A place counts through a resolution's H3 cells in order: 122 base cells, each split into 7
 * again and again, so a place divided by 7 is its parent's. `scripts/richness/hexes.py` numbers them the same way.
 */
const CHILDREN = 7;
const DIGIT_BITS = 3;
const FINEST_RESOLUTION = 15;
const BASE_CELL_SHIFT = 45n;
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
