<script setup lang="ts">
/**
 * First-visit guided tour of the map page: a welcome card, then six steps
 * that spotlight one or two parts of it (see Spotlight.vue). It picks the
 * busiest hex itself so the cell panel step has something to show, and clears
 * that selection when it ends. The tour is modal, so the map holds still under it.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import ListRow from '~/components/atoms/ListRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import Spotlight from '~/components/atoms/Spotlight.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import IconTile from '~/components/molecules/IconTile.vue';
import TourStepCard from '~/components/molecules/TourStepCard.vue';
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
    body: 'Picking a hex opens this panel: its record count, the species found there and a list of the records found inside. Pick a record for more information about it.',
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
    body: 'Explore is the map you are on. Near me shows what has been found around you or a place you pick. Analyse follows one species through the months of the year or across the decades. Areas compares places you draw.',
    targets: () => [boxOf('[data-tour="modes"]')],
  },
  {
    title: 'Beyond the map',
    enter: showHexPanel,
    body: 'Pick a species for a profile with more about it. There is also a representation of the Tree of Life that allows you to explore every group by its records.',
    targets: () => [boxOf('[popovertarget="site-menu"]'), speciesListBox()],
  },
];

const titleId = useId();
const spotlight = ref<InstanceType<typeof Spotlight>>();
const stepIndex = ref(WELCOME);
/** The welcome card is showing the reading and display settings instead. */
const isReadingOpen = ref(false);

const step = computed(() => STEPS[stepIndex.value]);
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
      <div class="flex min-h-0 flex-col px-5 pt-5 pb-4">
        <h2 :id="titleId" class="font-display text-xl">Reading and display</h2>
        <p class="mt-1 mb-4 text-sm text-muted">You can change these later under Settings.</p>
        <ReadingSettings />
      </div>
      <div class="tour-foot">
        <span>Saved in this browser</span>
        <button type="button" class="tour-btn primary ml-auto" @click="isReadingOpen = false">Done</button>
      </div>
    </template>
    <template v-else-if="!step">
      <div class="px-6 pt-6 pb-5">
        <h2 :id="titleId" class="font-display text-[1.75rem] leading-tight">Welcome to Taxonomap</h2>
        <p class="mt-2.5 text-[0.9375rem] leading-relaxed text-muted">
          Every hexagon on the map holds records of species found there, shared through
          <a href="https://www.gbif.org/occurrence/search" target="_blank" rel="noopener">GBIF</a>: sightings, samples,
          fossils and more, some dating back to 1500. Pick a cell, or search for a species or a place.
        </p>
      </div>
      <div class="px-4 pb-2">
        <ListSection title="Before you start" heading-tag="h3" />
        <ListRow @click="go(0)">
          <template #leading><IconTile icon="play" is-accent /></template>
          Take the tour
          <template #subtitle>{{ STEPS.length }} steps, about a minute</template>
          <template #trailing><UiIcon name="chevron-right" class="text-subtle" /></template>
        </ListRow>
        <ListRow @click="isReadingOpen = true">
          <template #leading><IconTile icon="sliders" /></template>
          Reading and display options
          <template #subtitle>Text size, italics, motion, map colours</template>
          <template #trailing><UiIcon name="chevron-right" class="text-subtle" /></template>
        </ListRow>
      </div>
      <div class="tour-foot">
        <span>Saved in this browser</span>
        <button type="button" class="tour-btn quiet ml-auto" @click="end">
          <KeyHint keys="esc" class="pointer-coarse:hidden" />Skip
        </button>
      </div>
    </template>
    <TourStepCard
      v-else
      :title="step.title"
      :title-id="titleId"
      :index="stepIndex"
      :total="STEPS.length"
      can-go-back
      @back="go(stepIndex - 1)"
      @next="go(stepIndex + 1)"
      @skip="end"
    >
      {{ step.body }}
    </TourStepCard>
  </Spotlight>
</template>
