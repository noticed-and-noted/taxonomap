<script setup lang="ts">
/**
 * Analyse's own tour, the first time a viewer opens Analyse. It points at the picker's two steps, then opens the
 * first starting species itself so it can show the timeline, the view tabs, Settings and the countries, and goes back
 * to the picker when it ends. A species already open (from a link) is kept, and the picker steps are skipped.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import Spotlight from '~/components/atoms/Spotlight.vue';
import { leadWithView, STARTING_SPECIES } from '~/lib/analyse/starting-species';
import type { ScreenBox } from '~/lib/tour';
import { panelPartBox } from '~/lib/tour-targets';
import { $analyseTaxon, $analyseView, analyseSpecies } from '~/stores/analyse';
import { $analysePanelOpen } from '~/stores/mode';
import { $tourOpen, finishAnalyseTour } from '~/stores/onboarding';

interface TourStep {
  title: string;
  body: string;
  /** What to spotlight; the first box anchors the tip. A step with none is skipped. */
  targets: () => (ScreenBox | null)[];
  enter?: () => void;
}

/** True once the tour has opened a species itself, so it closes it again at the end. */
let didPickSpecies = false;
/** Which way the last move went, so a step with nothing to show is skipped the same way. */
let direction = 1;

/** Opens the species that leads the starting list for the chosen view, unless one is open already. */
function pickSpecies() {
  if ($analyseTaxon.get() !== null) return;
  const view = $analyseView.get();
  const [first] = leadWithView(STARTING_SPECIES, view);
  if (!first) return;
  analyseSpecies(first.key, view);
  didPickSpecies = true;
}

/** Closes the species the tour opened, so the picker shows again (going back, or at the end). */
function unpickSpecies() {
  if (!didPickSpecies) return;
  $analyseTaxon.set(null);
  didPickSpecies = false;
}

const STEPS: TourStep[] = [
  {
    title: 'Two views',
    body: 'Migration follows a species through the months of the year. Spread follows it across the years, as it turns up in new places.',
    enter: unpickSpecies,
    targets: () => [panelPartBox('[data-tour="analyse-views"]')],
  },
  {
    title: 'Pick a species',
    body: 'Search any species in GBIF, or start from these. Next opens the first one to show you around.',
    enter: unpickSpecies,
    targets: () => [panelPartBox('[data-tour="analyse-species"]')],
  },
  {
    title: 'Play it through',
    body: 'Press play to step through the months, or the years on Spread, or click a bar to jump there. The map shades where it was recorded at each step. Click a hex on the map for its details.',
    enter: pickSpecies,
    targets: () => [panelPartBox('[data-tour="analyse-timeline"]')],
  },
  {
    title: 'Switch views',
    body: 'Move between Migration and Spread here. The species stays; Change, at the top, picks another.',
    targets: () => [panelPartBox('[data-tour="analyse-tabs"]')],
  },
  {
    title: 'Settings',
    body: 'Pick the years, keep to citizen science, or set the records against a baseline: more records can mean more people looking rather than more of the species.',
    targets: () => [panelPartBox('[data-tour="analyse-settings"]')],
  },
  {
    title: 'Country by country',
    body: 'When it was first recorded in each country, and how often since. Pick a country to see its records on the map.',
    targets: () => [panelPartBox('[data-tour="analyse-countries"]')],
  },
];

const titleId = useId();
const stepIndex = ref(0);

const step = computed(() => STEPS[stepIndex.value]!);
const isLast = computed(() => stepIndex.value === STEPS.length - 1);
const currentTargets = () => step.value.targets();

/** Closes the tour for good, back at the picker if the tour opened the species. */
function end() {
  unpickSpecies();
  finishAnalyseTour();
}

/** Moves to a step, running its setup; past the last one it ends. */
function go(index: number) {
  direction = index > stepIndex.value ? 1 : -1;
  if (index >= STEPS.length) return end();
  STEPS[index]?.enter?.();
  stepIndex.value = index;
}

/** Skips a step with nothing on screen, in the direction the viewer was going (forward from the first). */
function onSettled(count: number) {
  if (count) return;
  go(stepIndex.value === 0 ? 1 : stepIndex.value + direction);
}

onMounted(() => {
  $tourOpen.set(true);
  // The tour points into the panel, so it must be showing.
  $analysePanelOpen.set(true);
});

onBeforeUnmount(() => $tourOpen.set(false));
</script>

<template>
  <Spotlight :targets="currentTargets" :step-key="stepIndex" :labelledby="titleId" @settled="onSettled" @close="end">
    <h2 :id="titleId" class="font-display text-lg">{{ step.title }}</h2>
    <p class="mt-1 text-sm text-muted">{{ step.body }}</p>
    <div class="mt-3 flex items-center gap-2">
      <span class="mr-auto text-xs text-subtle tabular-nums">{{ stepIndex + 1 }} of {{ STEPS.length }}</span>
      <button v-if="!isLast" type="button" class="tour-btn quiet" @click="end">Skip</button>
      <button v-if="stepIndex > 0" type="button" class="tour-btn" @click="go(stepIndex - 1)">Back</button>
      <button type="button" class="tour-btn primary" @click="go(stepIndex + 1)">
        {{ isLast ? 'Done' : 'Next' }}
      </button>
    </div>
  </Spotlight>
</template>
