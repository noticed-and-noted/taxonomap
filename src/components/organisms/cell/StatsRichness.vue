<script setup lang="ts">
/**
 * The Stats tab's first section: how many species the cell holds and the fewest it likely holds, the most of them
 * found (a ring), its species split by class as blocks sized by share, and how well each main group is recorded.
 */
import { computed } from 'vue';
import ChartTip from '~/components/atoms/ChartTip.vue';
import { useChartHover } from '~/composables/useChartHover';
import { full, percent } from '~/lib/format';
import type { ClassBlock } from '~/lib/stats/classBlocks';
import type { GroupRecording } from '~/lib/stats/groups';
import type { NeighbourBenchmark } from '~/lib/stats/neighbourhood';
import { RECORDING_TIERS, type RecordingLevel } from '~/lib/stats/richness';
import type { CellSummary } from '~/lib/stats/summary';

const props = defineProps<{
  summary: CellSummary;
  blocks: readonly ClassBlock[];
  /** The neighbouring cells' species, null until they load or when too few have records. */
  neighbours: NeighbourBenchmark | null;
  /** True while the neighbouring cells' counts load. */
  isComparing: boolean;
}>();

/** The ring's radius in its 88-unit box, and the length of its circle. */
const RING_RADIUS = 38;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
/** The gap between the ring's segments, and each segment's length, one per recording tier. */
const SEGMENT_GAP = 6;
const SEGMENT_LENGTH = RING_LENGTH / RECORDING_TIERS - SEGMENT_GAP;
/** The word in the ring's middle for each level. */
const LEVEL_WORDS: Record<RecordingLevel, string> = {
  'poorly recorded': 'Poorly',
  'fairly recorded': 'Fairly',
  'well recorded': 'Well',
};

/** Where a segment starts, in degrees from three o'clock: the first at twelve, half a gap in. */
function segmentAngle(segment: number): number {
  return -90 + ((segment - 1) * 360) / RECORDING_TIERS + (SEGMENT_GAP / 2 / RING_LENGTH) * 360;
}
/** Fills for the class blocks in order, each with a text colour from the far end of the ramp. */
const BLOCK_COLOURS = [
  { fill: 'var(--ramp-4)', text: 'var(--ramp-0)' },
  { fill: 'var(--ramp-6)', text: 'var(--ramp-0)' },
  { fill: 'var(--ramp-2)', text: 'var(--ramp-7)' },
  { fill: 'var(--ramp-5)', text: 'var(--ramp-0)' },
];
/** The ring's colour by how well recorded the cell is. */
const RING_COLOURS: Record<RecordingLevel, string> = {
  'poorly recorded': 'var(--iucn-cr)',
  'fairly recorded': 'var(--iucn-nt)',
  'well recorded': 'var(--iucn-scale-lc)',
};
const OTHER_COLOUR = { fill: 'var(--surface-3)', text: 'var(--text-muted)' };

const blockHover = useChartHover();
const estimate = computed(() => props.summary.estimate);
/** Records for each new species now, so cells sharing a label still differ; null when none look missing. */
const recordsPerNewSpecies = computed(() => (estimate.value?.slope ? Math.round(1 / estimate.value.slope) : null));

/** A group's species, and the fewest it likely holds when it can be estimated. */
function groupSpecies({ species, estimate }: GroupRecording): string {
  return estimate ? `${full(species)} of ${full(Math.round(estimate.species))}` : `${full(species)} sp.`;
}

/**
 * The ring: how well recorded the cell is, one segment per tier met; a thin cell meets none. A cell with too many
 * species to estimate gets an empty ring with no level.
 */
const ring = computed((): { level: RecordingLevel | null; tier: number } | null => {
  if (estimate.value) return { level: estimate.value.level, tier: estimate.value.tier };
  if (props.summary.isTooThin) return { level: 'poorly recorded', tier: 0 };
  return props.summary.isTooMany ? { level: null, tier: 0 } : null;
});

/** The cell's species as a share of a well-recorded neighbour's. */
const nearbyShare = computed(() => (props.neighbours ? props.summary.speciesCount / props.neighbours.high : 0));

/** The cell's likely species: Chao1 as the floor and a well-recorded nearby cell as the ceiling, when it is higher. */
const likelyRange = computed(() => {
  const floor = estimate.value ? Math.round(estimate.value.species) : null;
  const ceiling = props.neighbours?.high ?? null;
  if (props.summary.isTooMany) return null;
  if (floor === null) return ceiling && ceiling > props.summary.speciesCount ? `Likely up to ${full(ceiling)}` : null;
  return ceiling && ceiling > floor ? `Likely ${full(floor)}–${full(ceiling)}` : `Likely ${full(floor)} or more`;
});
/** Blocks too narrow for their name, named in the line under the row instead. */
const captioned = computed(() => props.blocks.filter((block) => block.fits !== 'name'));

/** A block's fill and text colour. */
function colourOf(block: ClassBlock, index: number) {
  return block.isOther ? OTHER_COLOUR : (BLOCK_COLOURS[index] ?? OTHER_COLOUR);
}
</script>

<template>
  <section aria-labelledby="stats-richness" :aria-busy="isComparing" class="space-y-4">
    <h3 id="stats-richness" class="font-display text-lg leading-tight">Richness and coverage</h3>

    <div class="flex items-center gap-4">
      <div v-if="ring" class="flex shrink-0 flex-col items-center gap-0.5" aria-hidden="true">
        <svg viewBox="0 0 88 88" class="size-[5.5rem]">
          <circle
            v-for="segment in RECORDING_TIERS"
            :key="segment"
            cx="44"
            cy="44"
            :r="RING_RADIUS"
            fill="none"
            :stroke="ring.level && segment <= ring.tier ? RING_COLOURS[ring.level] : 'var(--surface-3)'"
            stroke-width="8"
            :stroke-dasharray="`${SEGMENT_LENGTH} ${RING_LENGTH}`"
            :transform="`rotate(${segmentAngle(segment)} 44 44)`"
          />
          <text x="44" y="50" text-anchor="middle" class="fill-current font-display text-lg">
            {{ ring.level ? LEVEL_WORDS[ring.level] : '–' }}
          </text>
        </svg>
        <span class="text-[0.6875rem] leading-tight text-subtle">{{ ring.level ? 'recorded' : 'not estimated' }}</span>
      </div>
      <div class="min-w-0">
        <p class="font-display text-2xl leading-tight tabular-nums">{{ full(summary.speciesCount) }}</p>
        <p class="text-sm text-muted">
          species recorded<span v-if="ring?.level" class="sr-only"
            >, {{ ring.level }}, meeting {{ ring.tier }} of {{ RECORDING_TIERS }} recording tiers</span
          >
        </p>
        <p v-if="likelyRange" class="mt-1 text-sm tabular-nums">{{ likelyRange }}</p>
        <p v-else-if="summary.isTooThin" class="mt-1 text-xs text-subtle">
          Too few records to estimate how many are missing.
        </p>
        <p v-else-if="summary.isTooMany" class="mt-1 text-xs text-subtle">
          Too many species to estimate at this size; zoom in, or see each group below.
        </p>
        <p v-if="recordsPerNewSpecies" class="mt-1 text-xs text-subtle tabular-nums">
          1 new species per {{ full(recordsPerNewSpecies) }} records.
        </p>
        <p v-if="isComparing" class="text-xs text-subtle">Comparing with nearby cells…</p>
        <p v-else-if="neighbours" class="text-xs text-subtle tabular-nums">
          <template v-if="nearbyShare < 1">
            {{ percent(nearbyShare) }} of the species of a well-recorded cell nearby;
          </template>
          <template v-else>More species than most cells nearby;</template>
          the {{ neighbours.cells }} around record {{ full(Math.round(neighbours.median)) }} typically.
        </p>
      </div>
    </div>

    <div v-if="blocks.length">
      <div class="flex h-11 gap-0.5 overflow-hidden rounded-md" role="img" aria-label="Species by class">
        <div
          v-for="(block, index) in blocks"
          :key="block.label"
          class="flex min-w-1 flex-col justify-center overflow-hidden px-2 text-xs leading-tight transition-opacity"
          :class="{ 'opacity-40': blockHover.isDimmed(index) }"
          :style="{
            flexGrow: block.share,
            flexBasis: 0,
            background: colourOf(block, index).fill,
            color: colourOf(block, index).text,
          }"
          @pointerdown="blockHover.show($event, index)"
          @pointermove="blockHover.show($event, index)"
          @pointerleave="blockHover.leave"
        >
          <template v-if="block.fits === 'name'">
            <span class="truncate font-medium">{{ block.label }}</span>
            <span class="tabular-nums">{{ full(block.species) }}</span>
          </template>
          <span v-else-if="block.fits === 'count'" class="truncate tabular-nums">{{ full(block.species) }}</span>
        </div>
      </div>
      <ChartTip
        v-if="blockHover.hover.value && blocks[blockHover.hover.value.index]"
        :x="blockHover.hover.value.x"
        :y="blockHover.hover.value.y"
        class="whitespace-nowrap"
        @dismiss="blockHover.clear"
      >
        <span class="font-medium text-text">{{ blocks[blockHover.hover.value.index]!.label }}</span>
        <span class="text-subtle"> · {{ full(blocks[blockHover.hover.value.index]!.species) }} species</span>
      </ChartTip>
      <p v-if="captioned.length" class="mt-1.5 text-xs text-muted">
        <span v-for="(block, index) in captioned" :key="block.label">
          {{ index ? ' · ' : '' }}{{ block.label }} {{ full(block.species) }}
        </span>
      </p>
    </div>

    <div>
      <h4 class="text-sm font-medium">Recording by group</h4>
      <p class="mb-2 text-xs text-muted">Species found of the fewest likely, per group. Under 1,000 records is thin.</p>
      <ul class="space-y-1 text-xs">
        <li
          v-for="group in summary.groups"
          :key="group.label"
          class="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3"
        >
          <span class="flex items-center gap-2">
            <span
              class="size-2 shrink-0 rounded-full"
              :style="{ background: group.estimate ? RING_COLOURS[group.estimate.level] : 'var(--surface-3)' }"
              aria-hidden="true"
            />
            {{ group.label }}
            <span v-if="group.estimate" class="sr-only">, {{ group.estimate.level }}</span>
          </span>
          <span class="text-right tabular-nums text-muted">{{ group.records ? groupSpecies(group) : '' }}</span>
          <span class="text-right tabular-nums" :class="group.isThin ? 'text-subtle' : 'text-muted'">
            {{ group.records ? `${full(group.records)} rec.` : 'unknown' }}
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>
