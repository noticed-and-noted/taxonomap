<script setup lang="ts">
/**
 * First-visit guided tour of the map page: a welcome card, then six steps
 * that spotlight one or two parts of it (see Spotlight.vue). It picks the
 * busiest hex itself so the cell panel step has something to show, and clears
 * that selection when it ends. Finishing or skipping hands over to the "Try
 * this" checklist. The tour is modal, so the map holds still under it.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import Spotlight from '~/components/atoms/Spotlight.vue';
import ReadingSettings from '~/components/organisms/settings/ReadingSettings.vue';
import { SHEET_QUERY } from '~/lib/breakpoints';
import type { ScreenBox } from '~/lib/tour';
import { boxOf, PANEL_SELECTOR, speciesListBox } from '~/lib/tour-targets';
import { clearHexSelection, $panel, $selectedHex } from '~/stores/explorer';
import { $busiestHexBox, $busiestHexRequest, $mapLoad } from '~/stores/map-messages';
import { $tourOpen, finishTour } from '~/stores/onboarding';

interface TourStep {
  title: string;
  body: string;
  /** What to spotlight; the first box anchors the tip. A step with none is skipped. */
  targets: () => (ScreenBox | null)[];
  enter?: () => void;
}

const WELCOME = -1;

let didSelectHex = false;
let stopWaitingForCells = () => {};
/** Which way the last move went, so a step with nothing to show is skipped the same way. */
let direction = 1;

/** Ask the map for its busiest hex; true once one is selected. */
function requestHex(): boolean {
  $busiestHexBox.set(null);
  $busiestHexRequest.set('select');
  didSelectHex = $busiestHexBox.get() !== null;
  return didSelectHex;
}

/** Select the busiest hex once (after the cells load, if they haven't); coming back keeps it, panel closed. */
function pickHex() {
  if ($panel.get() === 'hex') $panel.set('none');
  if (didSelectHex || requestHex()) return;
  stopWaitingForCells();
  // subscribe, not listen: the tiles may be in already, their cells still a frame from being drawn.
  stopWaitingForCells = $mapLoad.subscribe((load) => {
    if (load.loading) return;
    // The layer stores new cells on its next frame's draw, queued before this one.
    requestAnimationFrame(() => {
      if (stepIndex.value === 0 && !didSelectHex) requestHex();
    });
  });
}

/** Show the selected hex's panel again, if the tour picked one. */
function showHexPanel() {
  if ($selectedHex.get()) $panel.set('hex');
}

/** On phones the cell sheet covers the bottom row (Filters), so tuck it away; side panels can stay. */
function tuckSheet() {
  if (window.matchMedia(SHEET_QUERY).matches && $panel.get() === 'hex') $panel.set('none');
}

const STEPS: TourStep[] = [
  {
    title: 'Every hex contains records',
    body: 'Each hex contains records found in that area. They will grow and shrink depending on your zoom level.',
    enter: pickHex,
    targets: () => [$busiestHexBox.get(), boxOf('[data-tour="legend"]')],
  },
  {
    title: 'Inside a hex',
    body: 'Clicking a hex opens this panel: its record count, the species found there and a list of the records found inside. Click on a record for more information about it.',
    enter: showHexPanel,
    targets: () => [$selectedHex.get() ? boxOf(PANEL_SELECTOR) : null, $busiestHexBox.get()],
  },
  {
    title: 'Search',
    body: 'Find a species by common name or by scientific name. You can also search for places.',
    targets: () => [boxOf('[data-tour="search"]')],
  },
  {
    title: 'Filters',
    body: 'Narrow the map by what was found, when and where, how it was recorded and which source it came from.',
    enter: tuckSheet,
    targets: () => [boxOf('[data-tour="filters"]')],
  },
  {
    title: 'Three ways to look',
    body: 'Explore is the map you are on. Near me shows what has been found around you or a place you pick. Analyse follows one species through the months of the year or across the decades.',
    targets: () => [boxOf('[data-tour="modes"]')],
  },
  {
    title: 'Beyond the map',
    enter: showHexPanel,
    body: 'Clicking on a species will take you to a profile page with more information about it. There is also a representation of the Tree of Life that allows you to explore every group by its records.',
    targets: () => [boxOf('[popovertarget="site-menu"]'), speciesListBox()],
  },
];

const titleId = useId();
const spotlight = ref<InstanceType<typeof Spotlight>>();
const stepIndex = ref(WELCOME);
/** The welcome card is showing the reading and display settings instead. */
const isReadingOpen = ref(false);

const step = computed(() => STEPS[stepIndex.value]);
const isLast = computed(() => stepIndex.value === STEPS.length - 1);
const currentTargets = () => step.value?.targets() ?? [];

function end() {
  $busiestHexBox.set(null);
  if (didSelectHex) clearHexSelection();
  finishTour();
}

function go(index: number) {
  direction = index > stepIndex.value ? 1 : -1;
  if (index >= STEPS.length) return end();
  STEPS[index]?.enter?.();
  stepIndex.value = index;
}

function onSettled(count: number) {
  if (step.value && !count) go(stepIndex.value + direction);
}

// The map moves the hex's box when it resizes.
const stopFollowingHex = $busiestHexBox.listen(() => spotlight.value?.measure());

onMounted(() => $tourOpen.set(true));

onBeforeUnmount(() => {
  stopWaitingForCells();
  stopFollowingHex();
  $tourOpen.set(false);
});
</script>

<template>
  <Spotlight
    ref="spotlight"
    :targets="currentTargets"
    :step-key="stepIndex"
    :labelledby="titleId"
    :wide="!step"
    @settled="onSettled"
    @close="end"
  >
    <template v-if="!step && isReadingOpen">
      <h2 :id="titleId" class="font-display text-xl">Reading and display</h2>
      <p class="mt-1 mb-4 text-sm text-muted">Saved in this browser. You can change these later under Settings.</p>
      <ReadingSettings />
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="tour-btn primary" @click="isReadingOpen = false">Done</button>
      </div>
    </template>
    <template v-else-if="!step">
      <h2 :id="titleId" class="font-display text-xl">Welcome to Taxonomap</h2>
      <p class="mt-3 text-sm text-muted">
        Each hex you see on the globe contains records of species found within that area. These records come from the
        <a href="https://www.gbif.org/occurrence/search" target="_blank" rel="noopener">GBIF occurrence database</a>, a
        collection of the major biodiversity datasets.
      </p>
      <p class="mt-3 text-sm text-muted">
        Records can be sightings, samples, fossils and more. They date all the way back to 1500 and are updated
        continuously. Continue with the tour for a quick run through of the rest of the features.
      </p>
      <div class="mt-3 flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
        <button type="button" class="reading-link mr-auto" @click="isReadingOpen = true">
          <svg
            viewBox="0 0 24 24"
            class="size-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="4.5" r="1.5" />
            <path d="M5 8.5l7 1.5 7-1.5M12 10v4.5M12 14.5 9 21M12 14.5l3 6.5" />
          </svg>
          Reading and display options
        </button>
        <div class="flex w-full gap-2 sm:w-auto">
          <button type="button" class="reading-link skip-tour px-3" @click="end">Skip</button>
          <button type="button" class="tour-btn primary flex-2 sm:flex-none" @click="go(0)">Start tour</button>
        </div>
      </div>
    </template>
    <template v-else>
      <h2 :id="titleId" class="font-display text-lg">{{ step.title }}</h2>
      <p class="mt-1 text-sm text-muted">{{ step.body }}</p>
      <div class="mt-3 flex items-center gap-2">
        <span class="mr-auto text-xs text-subtle tabular-nums">{{ stepIndex + 1 }} of {{ STEPS.length }}</span>
        <button v-if="!isLast" type="button" class="tour-btn quiet" @click="end">Skip</button>
        <button type="button" class="tour-btn" @click="go(stepIndex - 1)">Back</button>
        <button type="button" class="tour-btn primary" @click="go(stepIndex + 1)">
          {{ isLast ? 'Done' : 'Next' }}
        </button>
      </div>
    </template>
  </Spotlight>
</template>

<style scoped>
.reading-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.75rem;
  color: var(--text);
  font-size: 0.875rem;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.skip-tour {
  color: var(--text-muted);
  text-decoration-color: currentColor;
}

.reading-link.skip-tour:hover {
  color: var(--text-muted);
  text-decoration-color: var(--accent);
}

.reading-link:hover {
  color: var(--accent);
}

@media (min-width: 640px) {
  .reading-link {
    min-height: 2.25rem;
  }
}
</style>
