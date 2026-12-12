<script setup lang="ts">
/**
 * The Stats tab's first section: how many species the cell holds, the share of its likely species found (a ring),
 * how it compares with the cells around it, and its species split by class as blocks sized by share.
 */
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import type { RicherThan } from '~/composables/useCellStats';
import { full, percent } from '~/lib/format';
import type { ClassBlock } from '~/lib/stats/classBlocks';
import type { CellSummary } from '~/lib/stats/summary';

const props = defineProps<{
  summary: CellSummary;
  blocks: readonly ClassBlock[];
  richer: RicherThan | null;
  neighboursLoading: boolean;
}>();

/** The ring's radius in its 88-unit box, and the length of its circle. */
const RING_RADIUS = 38;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
/** Fills for the class blocks in order, each with a text colour from the far end of the ramp. */
const BLOCK_COLOURS = [
  { fill: 'var(--ramp-4)', text: 'var(--ramp-0)' },
  { fill: 'var(--ramp-6)', text: 'var(--ramp-0)' },
  { fill: 'var(--ramp-2)', text: 'var(--ramp-7)' },
  { fill: 'var(--ramp-5)', text: 'var(--ramp-0)' },
];
const OTHER_COLOUR = { fill: 'var(--surface-3)', text: 'var(--text-muted)' };

const estimate = computed(() => props.summary.estimate);
const ringDash = computed(() => `${(estimate.value?.completeness ?? 0) * RING_LENGTH} ${RING_LENGTH}`);
/** Blocks too narrow for their name, named in the line under the row instead. */
const captioned = computed(() => props.blocks.filter((block) => block.fits !== 'name'));

/** A block's fill and text colour. */
function colourOf(block: ClassBlock, index: number) {
  return block.isOther ? OTHER_COLOUR : (BLOCK_COLOURS[index] ?? OTHER_COLOUR);
}
</script>

<template>
  <section aria-labelledby="stats-richness" class="space-y-4">
    <h3 id="stats-richness" class="font-display text-lg leading-tight">Richness and coverage</h3>

    <div class="flex items-center gap-4">
      <svg v-if="estimate" viewBox="0 0 88 88" class="size-[5.5rem] shrink-0" aria-hidden="true">
        <circle cx="44" cy="44" :r="RING_RADIUS" fill="none" stroke="var(--surface-3)" stroke-width="8" />
        <circle
          cx="44"
          cy="44"
          :r="RING_RADIUS"
          fill="none"
          stroke="var(--accent)"
          stroke-width="8"
          stroke-linecap="round"
          :stroke-dasharray="ringDash"
          transform="rotate(-90 44 44)"
        />
        <text x="44" y="50" text-anchor="middle" class="fill-current font-display text-lg">
          {{ percent(estimate.completeness) }}
        </text>
      </svg>
      <div class="min-w-0">
        <p class="font-display text-2xl leading-tight tabular-nums">
          {{ full(summary.speciesCount) }}
          <span v-if="estimate" class="text-muted">of ~{{ full(Math.round(estimate.species)) }}</span>
        </p>
        <p class="text-sm text-muted">
          <template v-if="estimate">likely species found · {{ estimate.level }}</template>
          <template v-else>species recorded</template>
        </p>
        <p v-if="richer" class="mt-1 text-sm">
          Richer than {{ richer.count }} of {{ richer.of }} neighbouring cell{{ richer.of === 1 ? '' : 's' }}
        </p>
        <SkeletonBlock v-else-if="neighboursLoading" height="0.875rem" width="12rem" class="mt-2" />
      </div>
    </div>

    <div v-if="blocks.length">
      <div class="flex h-11 gap-0.5 overflow-hidden rounded-md" role="img" aria-label="Species by class">
        <div
          v-for="(block, index) in blocks"
          :key="block.label"
          class="flex min-w-1 flex-col justify-center overflow-hidden px-2 text-xs leading-tight"
          :style="{
            flexGrow: block.share,
            flexBasis: 0,
            background: colourOf(block, index).fill,
            color: colourOf(block, index).text,
          }"
          :title="`${block.label}: ${full(block.species)} species`"
        >
          <template v-if="block.fits === 'name'">
            <span class="truncate font-medium">{{ block.label }}</span>
            <span class="tabular-nums">{{ full(block.species) }}</span>
          </template>
          <span v-else-if="block.fits === 'count'" class="truncate tabular-nums">{{ full(block.species) }}</span>
        </div>
      </div>
      <p v-if="captioned.length" class="mt-1.5 text-xs text-muted">
        <span v-for="(block, index) in captioned" :key="block.label">
          {{ index ? ' · ' : '' }}{{ block.label }} {{ full(block.species) }}
        </span>
      </p>
    </div>
  </section>
</template>
