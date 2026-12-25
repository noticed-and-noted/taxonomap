<script setup lang="ts">
/** The panel's Coverage tab: each group's hexagons by how well recorded they are, and where the gaps are for the one on the map. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import MiniSwitch from '~/components/atoms/MiniSwitch.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import StepBar from '~/components/atoms/StepBar.vue';
import StepPips from '~/components/atoms/StepPips.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { averageStep, countSteps, type Gap } from '~/lib/gis/coverage';
import type { Coverage } from '~/lib/gis/loadCoverage';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { $areGapsMarked, $ratedGroup, showGroup } from '~/stores/gis';
import GisGapRow from './GisGapRow.vue';

const props = defineProps<{ coverage: Coverage | undefined; gaps: readonly Gap[] | null; groupTitle: string }>();

const SKELETON_ROWS = 6;

const ratedGroup = useStore($ratedGroup);
const areGapsMarked = useStore($areGapsMarked);

/** The hexagon, when there is just the one, whose rating is given in words. */
const onlyHex = computed(() => (props.coverage?.hexes.length === 1 ? props.coverage.hexes[0]! : null));

/** The groups, best recorded first. */
const rows = computed(() => {
  const { coverage } = props;
  if (!coverage) return [];
  return coverage.groups
    .map(({ reference, title, ratings }) => {
      const counts = countSteps(coverage.hexes, ratings);
      return {
        reference,
        title,
        counts,
        average: averageStep(counts),
        step: onlyHex.value && ratings(onlyHex.value).step,
        summary: counts.map(({ step, count }) => `${SHORT_RECORDING_LABELS[step]} ${count}`).join(', '),
      };
    })
    .sort((left, right) => right.average - left.average);
});
</script>

<template>
  <section class="border-b border-border py-3.5">
    <h3 class="gis-heading">Each group <span class="text-xs font-normal text-subtle">Best recorded first</span></h3>
    <template v-if="!coverage">
      <SkeletonBlock
        v-for="row in SKELETON_ROWS"
        :key="row"
        class="mx-4 my-2.5"
        width="calc(100% - 2rem)"
        height="0.875rem"
        :label="row === 1 ? 'Loading each group' : ''"
      />
    </template>
    <button
      v-for="{ reference, title, counts, step, summary } in rows"
      :key="reference ?? ''"
      type="button"
      class="gis-row group-row"
      :aria-pressed="reference === ratedGroup"
      title="Show on the map"
      @click="showGroup(reference)"
    >
      <span class="truncate">{{ title }}</span>
      <span v-if="step !== null" class="flex items-center gap-2.5 text-xs text-muted">
        <StepPips class="w-23" :step="step" />{{ SHORT_RECORDING_LABELS[step] }}
      </span>
      <StepBar v-else :counts="counts" :label="summary" />
      <UiIcon name="chevron-right" size="0.875rem" />
    </button>
  </section>

  <section v-if="gaps?.length" class="py-3.5">
    <h3 class="gis-heading">
      Gaps for {{ groupTitle }}
      <span class="flex items-center gap-2 text-xs font-normal text-subtle">
        On the map
        <MiniSwitch
          :model-value="areGapsMarked"
          label="Mark the gaps on the map"
          @update:model-value="$areGapsMarked.set($event)"
        />
      </span>
    </h3>
    <GisGapRow v-for="(gap, index) in gaps" :key="gap.hex.place" class="min-h-9.5" :gap="gap" :number="index + 1" />
  </section>
  <p v-else-if="gaps" class="px-4 pt-3.5 pb-4 text-xs leading-relaxed text-subtle">
    No gaps for {{ groupTitle }}: every land hexagon here is fairly well recorded or better.
  </p>
</template>

<style scoped>
.group-row {
  display: grid;
  grid-template-columns: 5rem minmax(0, 1fr) 1rem;
  gap: 0.75rem;
}
</style>
