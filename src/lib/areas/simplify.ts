/** Fewer corners for a detailed outline, keeping the ones that shape it most (Visvalingam's method). */
import type { LngLat } from '~/lib/gbif/params';

/** How much a corner shapes the outline: the area of the triangle it makes with its neighbours. */
function weight(before: LngLat, corner: LngLat, after: LngLat): number {
  const doubled = (corner[0] - before[0]) * (after[1] - before[1]) - (after[0] - before[0]) * (corner[1] - before[1]);
  return Math.abs(doubled) / 2;
}

/** The most corners simplified one by one; a longer outline is thinned evenly to this first, so a huge file stays quick. */
const MAX_WEIGHED_CORNERS = 1000;

/** Every few corners of an outline too long to weigh whole. */
function thin(corners: readonly LngLat[]): LngLat[] {
  const step = Math.ceil(corners.length / MAX_WEIGHED_CORNERS);
  return corners.filter((_corner, index) => index % step === 0);
}

/**
 * Drops an outline's least important corners, one at a time, until `limit` are left.
 * @param corners The outline, open.
 */
export function simplify(corners: readonly LngLat[], limit: number): LngLat[] {
  const kept = thin(corners);
  while (kept.length > limit) {
    let [leastIndex, leastWeight] = [0, Infinity];
    kept.forEach((corner, index) => {
      const cornerWeight = weight(kept.at(index - 1)!, corner, kept[(index + 1) % kept.length]!);
      if (cornerWeight < leastWeight) [leastIndex, leastWeight] = [index, cornerWeight];
    });
    kept.splice(leastIndex, 1);
  }
  return kept;
}
