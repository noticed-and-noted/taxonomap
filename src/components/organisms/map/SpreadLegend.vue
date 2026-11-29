<script setup lang="ts">
/**
 * The map legend for Spread's first-records map: the year's new cells against those recorded before, as a bar
 * split to scale, with the counts beside their colours.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { full } from '~/lib/format';
import { $spreadYearOnly } from '~/stores/analyse';
import { $spreadYear } from '~/stores/spread';

const year = useStore($spreadYear);
const isYearOnly = useStore($spreadYearOnly);
const { current } = useSpreadMeasure();

const freshCells = computed(() => current.value?.fresh ?? 0);
const allCells = computed(() => current.value?.value ?? 0);
/** The new cells' share of the bar; a few new cells still get a sliver, so the colour is always keyed. */
const freshPercent = computed(() => (allCells.value ? (freshCells.value / allCells.value) * 100 : 0));
/** Every cell so far, or with a year alone only the cells recorded that year, as the map draws them. */
const allLabel = computed(() => (isYearOnly.value ? 'recorded' : 'in all'));
const ariaLabel = computed(
  () => `Cells in ${year.value}: ${full(freshCells.value)} new records, ${full(allCells.value)} ${allLabel.value}`,
);
</script>

<template>
  <div class="text-xs" data-testid="spread-legend" role="img" :aria-label="ariaLabel">
    <p class="mb-1 font-medium text-muted tabular-nums">Cells in {{ year }}</p>
    <div class="flex h-2.5 gap-0.5 overflow-hidden rounded-sm">
      <span v-if="freshCells" class="split fresh" :style="{ width: `${freshPercent}%` }"></span>
      <span class="split existing flex-1"></span>
    </div>
    <div class="mt-1 flex justify-between gap-3 text-subtle tabular-nums" aria-hidden="true">
      <span class="flex items-center gap-1.5"><span class="hex-dot fresh" />+{{ full(freshCells) }} new</span>
      <span class="flex items-center gap-1.5"
        ><span class="hex-dot existing" />{{ full(allCells) }} {{ allLabel }}</span
      >
    </div>
  </div>
</template>

<style scoped>
.fresh {
  background: var(--ramp-7);
}
.existing {
  background: var(--ramp-2);
}
.split {
  min-width: 0.375rem;
  transition: width var(--dur) var(--ease);
}
.hex-dot {
  display: inline-block;
  width: 0.75rem;
  height: 0.875rem;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
</style>
