<script setup lang="ts">
/**
 * What's near me (client:only). The persisted map switches to "pin" mode: click to drop a pin, search a place or use
 * geolocation. Location is rounded to 3 dp before any use. With an area, the panel is Explore's results panel for
 * the circle (stats, Species and Records tabs) with the radius in its band; without one, or while changing it, a
 * start view: the place search, Use my location and Drop a pin, and what happens to your location.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import ListRow from '~/components/atoms/ListRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import Notice from '~/components/atoms/Notice.vue';
import PanelFoot from '~/components/atoms/PanelFoot.vue';
import EmptyState from '~/components/molecules/EmptyState.vue';
import IconTile from '~/components/molecules/IconTile.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ShareButton from '~/components/molecules/ShareButton.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import HexPanel from '~/components/organisms/cell/HexPanel.vue';
import MapProgress from '~/components/organisms/map/MapProgress.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { occurrenceCount, RADIUS_STEPS_KM, type RadiusKm } from '~/lib/gbif';
import { circleRing } from '~/lib/gbif/params';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { boundsOf } from '~/lib/map/recordFit';
import { nearFilter, type Area } from '~/lib/near/data';
import { $occurrenceFilter } from '~/stores/filters';
import { $flyTo, $mapMode } from '~/stores/map-messages';
import {
  $nearAt,
  $nearCountFailed,
  $nearPanelOpen,
  $nearRadius,
  $nearTab,
  $nearThisMonth,
  $nearTotal,
  setNearLocation,
  zoomForRadius,
} from '~/stores/near';
import NearPlaceSearch from './NearPlaceSearch.vue';
import NearRadiusMenu from './NearRadiusMenu.vue';

const at = useStore($nearAt);
const radius = useStore($nearRadius);
const thisMonth = useStore($nearThisMonth);
const filter = useStore($occurrenceFilter);

const MONTH = new Date().getMonth() + 1;
const monthName = new Date().toLocaleString('en', { month: 'long' });

const panelOpen = useStore($nearPanelOpen);
const openPanel = () => $nearPanelOpen.set(true);
const closePanel = () => $nearPanelOpen.set(false);
/** The sheet has gone for a pin to be dropped, so the map says what to do next. */
const isDroppingPin = ref(false);
/** On a phone the sheet covers the map, so dropping a pin starts by getting it out of the way. */
const startPinDrop = () => {
  if (!window.matchMedia(SHEET_QUERY).matches) return;
  isDroppingPin.value = true;
  closePanel();
};
const geoState = ref<'idle' | 'asking' | 'denied' | 'unavailable'>('idle');
/** The start view, until an area is picked. */
const showsStart = computed(() => !at.value);

const area = computed<Area | null>(() =>
  at.value
    ? {
        lat: at.value.lat,
        lng: at.value.lng,
        radiusKm: radius.value,
        filter: filter.value,
        ...(thisMonth.value && { month: MONTH }),
      }
    : null,
);
const recordsFilter = computed(() => area.value && nearFilter(area.value));
const subtitle = computed(() => [`Within ${radius.value} km`, ...(thisMonth.value ? [monthName] : [])]);
const radiusModel = computed({ get: () => radius.value, set: (radiusKm: RadiusKm) => $nearRadius.set(radiusKm) });
const widerRadius = computed(() => RADIUS_STEPS_KM.find((radiusKm) => radiusKm > radius.value));
// Plain names, as Vue does not expose $-prefixed setup bindings to templates in dev mode.
const tabStore = $nearTab;
const widen = (radiusKm: RadiusKm) => $nearRadius.set(radiusKm);
const showAllMonths = () => $nearThisMonth.set(false);

const LOCATION_NOTES = {
  idle: { title: 'Use my location', detail: 'Read once, rounded to about 100 m' },
  asking: { title: 'Finding you…', detail: 'Read once, rounded to about 100 m' },
  denied: { title: 'Location permission was declined', detail: 'Allow it to try again, or drop a pin instead.' },
  unavailable: { title: 'Your location isn’t available right now', detail: 'Try again, or drop a pin instead.' },
} as const;
const isLocationRefused = computed(() => geoState.value === 'denied' || geoState.value === 'unavailable');
const isListingPlaces = ref(false);

function locate() {
  if (!('geolocation' in navigator)) {
    geoState.value = 'unavailable';
    return;
  }
  geoState.value = 'asking';
  navigator.geolocation.getCurrentPosition(
    (position) => {
      geoState.value = 'idle';
      // Rounded to 3 dp (~100 m) before it is used anywhere.
      setNearLocation(position.coords.latitude, position.coords.longitude);
    },
    (positionError) => {
      geoState.value = positionError.code === positionError.PERMISSION_DENIED ? 'denied' : 'unavailable';
    },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
  );
}

/** The header's summary waits on $nearTotal, so tell it the count, or that none is coming. */
function onSummarised(count: number | null, hasFailed: boolean) {
  $nearTotal.set(count);
  $nearCountFailed.set(hasFailed && count === null);
}

/** A closed sheet unmounts the HexPanel that reports the count, so count a new area here until it opens again. */
const { run: runClosedCount, cancel: cancelClosedCount } = useLatestLoad();
watch(recordsFilter, (areaFilter) => {
  cancelClosedCount();
  if (panelOpen.value || !areaFilter) return;
  onSummarised(null, false);
  void runClosedCount(async (signal) => {
    try {
      const count = await occurrenceCount(areaFilter, signal);
      if (!signal.aborted) onSummarised(count, false);
    } catch {
      if (!signal.aborted) onSummarised(null, true);
    }
  });
});
watch(panelOpen, (isOpen) => {
  if (!isOpen) return;
  isDroppingPin.value = false;
  cancelClosedCount();
});

/** Frame the pin and radius, zooming out if the panels leave too little room; filter changes leave the view where it is. */
function flyToArea() {
  if (!at.value) return;
  const { lat, lng } = at.value;
  $flyTo.set({
    kind: 'bounds',
    bbox: boundsOf(circleRing(lat, lng, radius.value)),
    maxZoom: zoomForRadius(radius.value),
    centre: [lng, lat],
  });
}

watch([at, radius], flyToArea);
watch(at, (point) => {
  // The search box remounts empty, so its listing flag must not outlive it.
  isListingPlaces.value = false;
  if (point) openPanel();
  else onSummarised(null, false);
});

onMounted(() => {
  $mapMode.set('pin');
  flyToArea();
  if (!at.value) onSummarised(null, false);
});

onBeforeUnmount(() => {
  $mapMode.set('explore');
});
</script>

<template>
  <div class="near-explorer pointer-events-none absolute inset-0 z-10">
    <!-- Below the top row of pills, so a note never runs under the basemap switch; over the map, not the panel. -->
    <MapProgress class="absolute left-1/2 top-12 -translate-x-1/2" :class="{ 'beside-panel': panelOpen }" />

    <Notice v-if="isDroppingPin" class="absolute left-1/2 top-3 w-max -translate-x-1/2"
      >Tap the map to drop a pin</Notice
    >

    <div class="pointer-events-auto">
      <ResponsivePanel
        title="Near me"
        :subtitle="at ? subtitle : ['Pick an area']"
        :open="panelOpen"
        collapsible
        flush
        tab-label="Near me"
        @close="closePanel"
        @collapse="closePanel"
        @open="openPanel"
      >
        <template v-if="at" #leading>
          <QuietIconButton icon="chevron-left" label="Change area" @click="$nearAt.set(null)" />
        </template>
        <template v-if="at" #actions>
          <ShareButton />
        </template>

        <section v-if="showsStart" class="flex min-h-0 flex-1 flex-col" aria-label="Pick an area">
          <NearPlaceSearch v-model:is-listing="isListingPlaces" />
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
            <template v-if="!isListingPlaces">
              <ListSection title="Start here" heading-tag="h3" class="mt-2" />
              <ListRow :disabled="geoState === 'asking'" :aria-busy="geoState === 'asking'" @click="locate">
                <template #leading><IconTile icon="locate" :is-accent="!isLocationRefused" /></template>
                {{ LOCATION_NOTES[geoState].title }}
                <template #subtitle>{{ LOCATION_NOTES[geoState].detail }}</template>
              </ListRow>
              <ListRow @click="startPinDrop">
                <template #leading><IconTile icon="map-pin" /></template>
                Drop a pin
                <template #subtitle>
                  <span class="pointer-coarse:hidden">Click</span><span class="hidden pointer-coarse:inline">Tap</span>
                  anywhere on the map
                </template>
              </ListRow>

              <ListSection title="Your location" heading-tag="h3" class="mt-3" />
              <p class="px-2 text-[0.8125rem] leading-relaxed text-muted">
                If you use your location, it’s read once, rounded to about 100 m, and only sent to GBIF as a search
                area. It appears in the page address so you can share the view. Nothing else is stored or tracked.
              </p>
            </template>
            <p class="sr-only" role="status">
              {{ isLocationRefused ? `${LOCATION_NOTES[geoState].title}. ${LOCATION_NOTES[geoState].detail}` : '' }}
            </p>
          </div>
          <PanelFoot v-if="isListingPlaces">
            <template #hints>
              <span class="hint"><KeyHint keys="↑↓" />Move</span>
              <span class="hint"><KeyHint keys="↵" />Go there</span>
              <span class="hint"><KeyHint keys="esc" />Close</span>
            </template>
          </PanelFoot>
        </section>

        <HexPanel v-else :area="recordsFilter" :tab-store="tabStore" @summarised="onSummarised">
          <template #band-actions>
            <NearRadiusMenu v-if="area" v-model="radiusModel" :area="area" />
          </template>
          <template #empty>
            <EmptyState
              class="m-4"
              icon="map-pin"
              :title="`No records here yet${thisMonth ? ` for ${monthName}` : ''}`"
              :detail="`Try a larger radius${thisMonth ? ' or all months' : ''}.`"
            >
              <template #actions>
                <button v-if="widerRadius" type="button" class="row-action" @click="widen(widerRadius)">
                  Widen to {{ widerRadius }} km
                </button>
                <button v-if="thisMonth" type="button" class="row-action" @click="showAllMonths">All months</button>
              </template>
            </EmptyState>
          </template>
        </HexPanel>
      </ResponsivePanel>
    </div>
  </div>
</template>

<style scoped>
@media (min-width: 768px) {
  /* Centred on the map left of the open panel, and narrow enough to clear the rail and the panel. */
  .beside-panel {
    left: calc((100% - var(--panel-width) - 0.75rem) / 2);
    --map-status-max-width: calc(100% - var(--panel-width) - 8rem);
  }
}
</style>
