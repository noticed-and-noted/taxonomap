<script setup lang="ts">
/**
 * Analyse's own tour, the first time a viewer opens Analyse. A centred card says what Analyse is, with the panel lit, then it points at
 * the picker's two steps, then opens the
 * first starting species itself so it can show the timeline on Spread and then Migration, Settings, the countries and the player left when the panel is hidden, and goes back
 * to the picker when it ends. A species already open (from a link) is put away while the tour runs, so it always
 * starts at the picker, and comes back when it ends.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import Spotlight from '~/components/atoms/Spotlight.vue';
import { speciesForView, STARTING_SPECIES } from '~/lib/analyse/starting-species';
import { SHEET_QUERY } from '~/lib/breakpoints';
import type { ScreenBox } from '~/lib/tour';
import { boxOf, PANEL_SELECTOR, panelPartBox } from '~/lib/tour-targets';
import { $analyseTaxon, $analyseView, analyseSpecies, type AnalyseView } from '~/stores/analyse';
import { $analysePanelOpen } from '~/stores/mode';
import { $tourOpen, finishAnalyseTour } from '~/stores/onboarding';

interface TourStep {
  title: string;
  body: string;
  /** What to spotlight; the first box anchors the tip. None at all centres the card; none found skips the step. */
  targets: () => (ScreenBox | null)[];
  /** Centres the card over the page rather than beside its first target (not on phones, where it would hide the sheet). */
  centred?: boolean;
  enter?: () => void;
}

/** True once the tour has opened a species itself, so it closes it again at the end. */
let didPickSpecies = false;
/** The view chosen at the picker before the tour switched it, so it can be put back. */
let chosenView: AnalyseView | null = null;
/** Which way the last move went, so a step with nothing to show is skipped the same way. */
let direction = 1;

/** Opens the species that leads the starting list for the chosen view, unless one is open already. */
function pickSpecies() {
  if ($analyseTaxon.get() !== null) return;
  const view = $analyseView.get();
  const [first] = speciesForView(STARTING_SPECIES, view);
  if (!first) return;
  analyseSpecies(first.key, view);
  didPickSpecies = true;
}

/** Closes the species the tour opened, and puts back the view chosen at the picker (going back, or at the end). */
function unpickSpecies() {
  if (chosenView !== null) $analyseView.set(chosenView);
  chosenView = null;
  if (!didPickSpecies) return;
  $analyseTaxon.set(null);
  didPickSpecies = false;
}

/**
 * A step's setup that switches to a view and opens a species in it, remembering the view chosen at the picker.
 * @param view The view the step shows.
 * @returns The step's `enter`.
 */
function showView(view: AnalyseView): () => void {
  return () => {
    chosenView ??= $analyseView.get();
    $analyseView.set(view);
    pickSpecies();
  };
}

const STEPS: TourStep[] = [
  {
    title: 'Analyse a species',
    body: 'See how species records change over time, either month by month or year by year. Watch invasive species spread, and migratory species travel.',
    targets: () => [boxOf(PANEL_SELECTOR)],
    centred: true,
  },
  {
    title: 'Two views',
    body: 'Migration follows a species through the months of the year. Spread follows it across the years, as it turns up in new places.',
    enter: unpickSpecies,
    targets: () => [panelPartBox('[data-tour="analyse-views"]')],
  },
  {
    title: 'Pick a species',
    body: 'Search any species in GBIF, or start from these pre-selected options. Click one to see it on the map.',
    enter: unpickSpecies,
    targets: () => [panelPartBox('[data-tour="analyse-species"]')],
  },
  {
    title: 'Spread over time',
    body: 'See the records increase over time, the play button will step through the years automatically, or you can step through manually.',
    enter: showView('spread'),
    targets: () => [panelPartBox('[data-tour="analyse-timeline"]')],
  },
  {
    title: 'Migration through the months',
    body: 'See the records move around the map month by month, the controls are the same.',
    enter: showView('migration'),
    targets: () => [panelPartBox('[data-tour="analyse-timeline"]')],
  },
  {
    title: 'Settings',
    body: 'Fine tune the settings to gain greater insight. Change how the map tiles are calculated to account for the natural increase in record count amongst other options.',
    targets: () => [panelPartBox('[data-tour="analyse-settings"]')],
  },
  {
    title: 'Countries',
    body: 'Find where on the map to find relevant data. Sort by the first record or the number of records found there.',
    enter: openPanel,
    targets: () => [panelPartBox('[data-tour="analyse-countries"]')],
  },
  {
    title: 'More room for the map',
    body: 'Hide the panel with this tab for a wider view of the map. The timeline gets its own controls, and the tab brings the panel back.',
    enter: () => $analysePanelOpen.set(false),
    targets: () => [boxOf('.side-panel .edge-tab'), boxOf('[data-tour="analyse-player"]')],
  },
];

// The species open when the tour began (from a link), put back when it ends.
const linkedTaxon = $analyseTaxon.get();
const linkedView = $analyseView.get();
$analyseTaxon.set(null);

const titleId = useId();
const stepIndex = ref(0);

const step = computed(() => STEPS[stepIndex.value]!);
const isLast = computed(() => stepIndex.value === STEPS.length - 1);
const currentTargets = () => step.value.targets();

/** True when the panel is a bottom sheet, where a centred card would cover it, so the card sits above it instead. */
const isSheet = () => window.matchMedia(SHEET_QUERY).matches;

/** Shows the panel, which every step but the last points into. */
function openPanel() {
  $analysePanelOpen.set(true);
}

/** Closes the tour for good, back at the picker, or at the species that was open before it. */
function end() {
  openPanel();
  unpickSpecies();
  if (linkedTaxon !== null) {
    $analyseView.set(linkedView);
    $analyseTaxon.set(linkedTaxon);
  }
  finishAnalyseTour();
}

/** Moves to a step, running its setup; past the last one it ends. */
function go(index: number) {
  direction = index > stepIndex.value ? 1 : -1;
  if (index >= STEPS.length) return end();
  STEPS[index]?.enter?.();
  stepIndex.value = index;
}

/** Skips a step whose targets aren't on screen, in the direction the viewer was going (forward from the first). */
function onSettled(count: number) {
  if (count || !step.value.targets().length) return;
  go(stepIndex.value === 0 ? 1 : stepIndex.value + direction);
}

onMounted(() => {
  $tourOpen.set(true);
  openPanel();
});

onBeforeUnmount(() => $tourOpen.set(false));
</script>

<template>
  <Spotlight
    :targets="currentTargets"
    :step-key="stepIndex"
    :labelledby="titleId"
    :centred="step.centred === true && !isSheet()"
    @settled="onSettled"
    @close="end"
  >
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
