<script setup lang="ts">
/**
 * Loading stand-in for the tree's chart: a made-up partition with a shimmer that sweeps clockwise round the sunburst,
 * or a few plain blocks.
 */
import { arc } from 'd3-shape';

import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import type { TreeLayout } from '~/lib/tree/groups';

defineProps<{ layout: TreeLayout }>();

/** One made-up node: its depth below the focus, and its share of the circle (0 to 1). */
type Ghost = { depth: number; x0: number; x1: number };

const LEVELS = 3;
const VIEW = 400;
const RING = VIEW / 2 / (LEVELS + 1);
const SWEEP_SECONDS = 1.8;
const SWEEP_DURATION = `${SWEEP_SECONDS}s`;
/** Gaps, in viewBox units, between neighbouring rings and round the centre. */
const RING_GAP = 3;
const CENTRE_GAP = 2;
/** Angle, in radians, between neighbouring arcs, measured at PAD_RADIUS. */
const PAD_ANGLE = 0.012;
const PAD_RADIUS = RING * 1.5;

/** Branch weights per level: each entry splits its parent into those shares. */
const BRANCHES: number[][] = [
  [3, 2, 2, 1],
  [2, 1, 1, 1, 1, 2, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const CHILD_COUNTS: number[][] = [[4], [2, 3, 2, 1], [3, 2, 2, 2, 3, 2, 2, 2]];

function splitLevel(parents: Ghost[], weights: number[], counts: number[], depth: number): Ghost[] {
  const children: Ghost[] = [];
  let next = 0;
  parents.forEach((parent, parentIndex) => {
    const shares = weights.slice(next, next + (counts[parentIndex] ?? 1));
    next += shares.length;
    const total = shares.reduce((sum, share) => sum + share, 0);
    let start = parent.x0;
    for (const share of shares) {
      const end = start + ((parent.x1 - parent.x0) * share) / total;
      children.push({ depth, x0: start, x1: end });
      start = end;
    }
  });
  return children;
}

const ghosts: Ghost[] = [];
let level: Ghost[] = [{ depth: 0, x0: 0, x1: 1 }];
for (let depth = 0; depth < LEVELS; depth++) {
  level = splitLevel(level, BRANCHES[depth] ?? [], CHILD_COUNTS[depth] ?? [], depth + 1);
  ghosts.push(...level);
}

const arcPath = arc<Ghost>()
  .startAngle((ghost) => ghost.x0 * 2 * Math.PI)
  .endAngle((ghost) => ghost.x1 * 2 * Math.PI)
  .padAngle(PAD_ANGLE)
  .padRadius(PAD_RADIUS)
  .innerRadius((ghost) => ghost.depth * RING)
  .outerRadius((ghost) => (ghost.depth + 1) * RING - RING_GAP);

const sweepDelay = (ghost: Ghost) => ({ animationDelay: `${(ghost.x0 * SWEEP_SECONDS).toFixed(2)}s` });
</script>

<template>
  <svg
    v-if="layout === 'sunburst'"
    :viewBox="`${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`"
    class="absolute inset-0 size-full"
    aria-hidden="true"
  >
    <path
      v-for="(ghost, index) in ghosts"
      :key="index"
      :d="arcPath(ghost) ?? ''"
      class="ghost"
      :style="sweepDelay(ghost)"
    />
    <circle :r="RING - CENTRE_GAP" class="ghost still" />
  </svg>
  <div v-else class="grid h-full grid-cols-3 grid-rows-[3fr_1fr] gap-0.5" aria-hidden="true">
    <SkeletonBlock height="100%" class="col-span-3" />
    <SkeletonBlock height="100%" class="col-span-2" />
    <SkeletonBlock height="100%" />
  </div>
</template>

<style scoped>
.ghost {
  fill: var(--surface-2);
  animation: sweep v-bind(SWEEP_DURATION) var(--ease) infinite;
}

/* The centre holds still, so the sweep has an anchor. */
.still {
  animation: none;
}

@keyframes sweep {
  0%,
  100% {
    fill: var(--surface-2);
  }

  50% {
    fill: var(--surface-3);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ghost {
    animation: none;
  }
}
</style>
