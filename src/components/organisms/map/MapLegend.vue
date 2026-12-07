<script setup lang="ts">
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { NO_RAIL_QUERY } from '~/lib/breakpoints';
import { $activeFilterCount, FILTER_GROUPS } from '~/lib/filter-groups';
import { full } from '~/lib/format';
import { nearestDistanceText, nearestRecords, type NearestRecords } from '~/lib/map/taxonView';
import { rampColors } from '~/lib/ramp';
import { $mapView, $panel } from '~/stores/explorer';
import { $groupCounts, $occurrenceFilter } from '~/stores/filters';
import { flyToNearest } from '~/stores/fly-to-taxa';
import { $legendScale } from '~/stores/legend';
import { $mapLoad, $railOpen, $viewCheck } from '~/stores/map-messages';
import { $nearMode } from '~/stores/near';
import { $analyseMinRecords } from '~/stores/analyse';
import { $ramp } from '~/stores/ramp';
import { $spreadHeatShowing } from '~/stores/spread';
import { $spreadHeatLoading, $spreadHeatNearest } from '~/stores/spread-nearest';

const viewCheck = useStore($viewCheck);
const isSpreadHeat = useStore($spreadHeatShowing);
const isSpreadHeatLoading = useStore($spreadHeatLoading);
// Not while Spread's cells or baseline load, which would say there are none for a moment.
const isEmpty = computed(() => viewCheck.value.isEmpty && !(isSpreadHeat.value && isSpreadHeatLoading.value));
const spreadNearest = useStore($spreadHeatNearest);
const minRecords = useStore($analyseMinRecords);
const isHiddenByMinimum = computed(() => isSpreadHeat.value && Boolean(spreadNearest.value?.isHiddenByMinimum));
const view = useStore($mapView);
const filter = useStore($occurrenceFilter);
const isNearMode = useStore($nearMode);
const colors = ref<string[]>(rampColors());
const scale = useStore($legendScale);
const labels = computed(() => scale.value.labels);
const title = computed(() => scale.value.title);
/** Every other bin boundary's label, so labels never collide at narrow widths. */
const shownLabels = computed(() => labels.value.filter((_label, index) => index % 2 === 0));

/** The nearest records once looked up; null when nothing matches anywhere. */
const nearest = ref<NearestRecords | null>();
const { loading, error, run } = useLatestLoad();

watch(
  [isEmpty, view, filter],
  () => {
    // Keep the last answer while a pan looks again, so the button doesn't flicker.
    // Spread's heat map finds its nearest cell in the cells it has, so it asks GBIF nothing.
    if (!isEmpty.value || isSpreadHeat.value) {
      nearest.value = undefined;
      return;
    }
    const centre: [number, number] = [view.value.lng, view.value.lat];
    void run(async (signal) => {
      const found = await nearestRecords(filter.value, centre);
      if (!signal.aborted) nearest.value = found;
    });
  },
  { immediate: true },
);

/** The nearest records to fly to: Spread's heat map's own cells there, or GBIF's records. */
const closest = computed(() => (isSpreadHeat.value ? spreadNearest.value?.nearest : nearest.value));

const mapLoad = useStore($mapLoad);
const filterCount = useStore($activeFilterCount);

/**
 * A filter came off an empty map, so records may be on their way. Only then does the
 * notice show it's loading: panning an empty map or adding a filter keeps it steady.
 */
const isLoosening = ref(false);
watch(filterCount, (count, previous) => {
  // Every tile was cached: nothing to wait for.
  if (isEmpty.value && count < previous && mapLoad.value.loading) isLoosening.value = true;
});
// Ends on the map's first check after the tiles are in, so the old notice never flashes back.
watch(viewCheck, () => {
  if (!mapLoad.value.loading) isLoosening.value = false;
});
const isChecking = computed(() => isEmpty.value && isLoosening.value);

const isEmptyAnywhere = computed(() => isEmpty.value && closest.value === null && !isHiddenByMinimum.value);

/** The notice's button, if any: nothing while checking or before the nearest records are known. */
const action = computed(() => {
  if (isChecking.value || !isEmpty.value) return null;
  // Near me stays on its pin, so it offers no fly.
  if (closest.value) return isNearMode.value ? null : 'fly';
  // Analyse has no filters to edit.
  return isEmptyAnywhere.value && !isSpreadHeat.value ? 'edit' : null;
});

const nearestDistance = computed(() => nearestDistanceText(closest.value?.distanceKm ?? 0));

const ariaLabel = computed(() => {
  if (isHiddenByMinimum.value) return `No hexagon has ${full(minRecords.value)} or more records`;
  if (isEmpty.value) return 'No records per hexagon in this view';
  const range = `on a logarithmic scale from ${labels.value[0]} to over ${labels.value[labels.value.length - 1]}`;
  return scale.value.isFixed ? `${title.value} per hexagon, ${range}` : `Records per hexagon, ${range} at this zoom`;
});

/** Open the filters where this screen keeps them, at the first group with something set. */
function editFilters() {
  if (window.matchMedia(NO_RAIL_QUERY).matches) {
    $panel.set('filters');
    return;
  }
  const counts = $groupCounts.get();
  $railOpen.set(FILTER_GROUPS.find((group) => counts[group.id])?.id ?? 'what');
}

let observer: MutationObserver | undefined;
let unlisten: (() => void) | undefined;
onMounted(() => {
  observer = new MutationObserver(() => (colors.value = rampColors()));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  unlisten = $ramp.listen(() => (colors.value = rampColors()));
});
onBeforeUnmount(() => {
  observer?.disconnect();
  unlisten?.();
});
</script>

<template>
  <div class="map-legend" data-testid="map-legend">
    <div role="img" :aria-label="ariaLabel">
      <p class="mb-1 text-xs font-medium text-muted">{{ title }}</p>
      <SkeletonBlock v-if="isChecking" height="0.625rem" rounded="sm" />
      <div v-else class="flex h-2.5 overflow-hidden rounded-sm">
        <span
          v-for="colour in colors"
          :key="colour"
          class="swatch flex-1"
          :style="{ background: isEmpty ? 'var(--border)' : colour }"
        ></span>
      </div>
      <Transition name="fold">
        <div v-if="!isEmpty" class="fold" aria-hidden="true">
          <div>
            <!-- Spread evenly from edge to edge, the first and last flush with the bar's ends. -->
            <div class="mt-0.5 flex h-3.5 justify-between text-xs text-subtle tabular-nums">
              <span v-for="label in shownLabels" :key="label" class="whitespace-nowrap">{{ label }}</span>
            </div>
          </div>
        </div>
      </Transition>
    </div>
    <!-- Always rendered, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <!-- A leaving fold keeps its last content, so the text holds still while it closes. -->
      <Transition name="fold">
        <div v-if="isEmpty" class="fold">
          <div>
            <p v-if="isChecking" class="mt-2 text-sm">Looking for records…</p>
            <template v-else-if="isHiddenByMinimum">
              <p class="mt-2 text-sm">No hexagons shown</p>
              <p class="mt-0.5 text-xs text-subtle tabular-nums">
                None has {{ full(minRecords) }} or more records. Lower Fewest records in Settings.
              </p>
            </template>
            <template v-else>
              <p class="mt-2 text-sm tabular-nums">
                {{ isEmptyAnywhere ? '0 records anywhere' : '0 records in view' }}
              </p>
              <p v-if="isEmptyAnywhere" class="mt-0.5 text-xs text-subtle">No records match these filters.</p>
              <p v-else-if="closest" class="mt-0.5 text-xs text-subtle">
                Closest are {{ nearestDistance }} <span class="whitespace-nowrap">{{ closest.direction }}</span
                >.
              </p>
              <p v-else-if="error && !loading" class="mt-0.5 text-xs text-subtle">Try zooming out.</p>
            </template>
          </div>
        </div>
      </Transition>
    </div>
    <Transition name="fold">
      <div v-if="action" class="fold">
        <div>
          <LegendAction v-if="action === 'fly' && closest" @click="flyToNearest(closest)">Fly to nearest</LegendAction>
          <LegendAction v-else @click="editFilters">Edit filters</LegendAction>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.swatch {
  transition: background-color var(--dur) var(--ease);
}
/* Folds open and shut by animating its one grid row between 0fr and 1fr: no height to measure.
   Its child must have no fixed height, or the row can't shrink below it. */
.fold {
  display: grid;
  grid-template-rows: 1fr;
}
.fold > * {
  min-height: 0;
}
.fold-enter-active,
.fold-leave-active {
  transition:
    grid-template-rows var(--dur) var(--ease),
    opacity var(--dur) var(--ease);
}
/* Clipped only while moving, so a focused button's ring isn't cut off at rest. */
.fold-enter-active > *,
.fold-leave-active > * {
  overflow: hidden;
}
.fold-enter-from,
.fold-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}
</style>
