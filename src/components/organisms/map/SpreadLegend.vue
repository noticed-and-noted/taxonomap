<script setup lang="ts">
/**
 * The map legend for Spread's first-records map: the year's new cells against those recorded before, as a bar
 * split to scale, with the counts (estimates, from GBIF's tiles: ~) beside their colours. With no cell in view, it says how far the nearest is and
 * offers to fly there, as the density legend does for records.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { spreadCollection } from '~/lib/analyse/spread';
import { full } from '~/lib/format';
import type { Hex } from '~/lib/map/occGrid';
import { nearestDistanceText, nearestHex } from '~/lib/map/taxonView';
import { $spreadYearOnly } from '~/stores/analyse';
import { $mapView } from '~/stores/explorer';
import { flyToNearest } from '~/stores/fly-to-taxa';
import { $viewCheck } from '~/stores/map-messages';
import { $spreadSummaryCells, $spreadTilesLoading, $spreadYear } from '~/stores/spread';

const year = useStore($spreadYear);
const isYearOnly = useStore($spreadYearOnly);
const viewCheck = useStore($viewCheck);
const summaryCells = useStore($spreadSummaryCells);
const isLoadingTiles = useStore($spreadTilesLoading);
const view = useStore($mapView);
const { current } = useSpreadMeasure();

const freshCells = computed(() => current.value?.fresh ?? 0);
const allCells = computed(() => current.value?.value ?? 0);
/** The new cells' share of the bar; a few new cells still get a sliver, so the colour is always keyed. */
const freshPercent = computed(() => (allCells.value ? (freshCells.value / allCells.value) * 100 : 0));
/** Every cell so far, or with a year alone only the cells recorded that year, as the map draws them. */
const allLabel = computed(() => (isYearOnly.value ? 'recorded' : 'in all'));

// Not while the cells for newly shown tiles load, which would say there are none for a moment.
const isEmpty = computed(() => viewCheck.value.isEmpty && !isLoadingTiles.value);

/**
 * The cell nearest the map's centre for the year, from the whole-world picture already loaded (Spread's own cells load
 * only where shown): no request needed.
 */
const nearest = computed(() => {
  if (!isEmpty.value || !summaryCells.value) return null;
  // The store's own cells, not the read-only copy useStore hands back, so they stay MapLibre's mutable shape.
  const drawn = spreadCollection($spreadSummaryCells.get()!, year.value, isYearOnly.value).features as Hex[];
  return nearestHex(drawn, [view.value.lng, view.value.lat]);
});

const ariaLabel = computed(() => {
  if (isEmpty.value) return `No cells in view in ${year.value}`;
  return `Cells in ${year.value}: about ${full(freshCells.value)} new, ${full(allCells.value)} ${allLabel.value}`;
});
</script>

<template>
  <div class="spread-legend text-xs" data-testid="spread-legend">
    <div role="img" :aria-label="ariaLabel">
      <p class="mb-1 font-medium text-muted tabular-nums">Cells in {{ year }}</p>
      <div class="flex h-2.5 gap-0.5 overflow-hidden rounded-sm" :class="{ empty: isEmpty }">
        <span v-if="freshCells" class="split fresh" :style="{ width: `${freshPercent}%` }"></span>
        <span class="split existing flex-1"></span>
      </div>
      <div v-if="!isEmpty" class="mt-1 flex justify-between gap-3 text-subtle tabular-nums" aria-hidden="true">
        <span class="flex items-center gap-1.5"><span class="hex-dot fresh" />~{{ full(freshCells) }} new</span>
        <span class="flex items-center gap-1.5"
          ><span class="hex-dot existing" />~{{ full(allCells) }} {{ allLabel }}</span
        >
      </div>
    </div>
    <!-- Always rendered, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <template v-if="isEmpty">
        <p class="mt-2 text-sm tabular-nums">0 cells in view</p>
        <p v-if="nearest" class="mt-0.5 text-subtle">
          Closest is {{ nearestDistanceText(nearest.distanceKm) }}
          <span class="whitespace-nowrap">{{ nearest.direction }}</span
          >.
        </p>
        <p v-else class="mt-0.5 text-subtle">No cells in {{ year }}.</p>
      </template>
    </div>
    <LegendAction v-if="nearest" @click="flyToNearest(nearest)">Fly to nearest</LegendAction>
  </div>
</template>

<style scoped>
.fresh {
  background: var(--spread-new);
}
.existing {
  background: var(--ramp-2);
}
/* Greyed, as the density legend's ramp is, while nothing is in view. */
.empty .split {
  background: var(--border);
}
.split {
  min-width: 0.375rem;
  transition:
    width var(--dur) var(--ease),
    background-color var(--dur) var(--ease);
}
.hex-dot {
  display: inline-block;
  width: 0.75rem;
  height: 0.875rem;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
</style>
