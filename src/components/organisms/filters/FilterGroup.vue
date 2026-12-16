<script setup lang="ts">
/**
 * The controls for one filter group. Rendered in the rail's flyout on
 * desktop and stacked in the Filters sheet on phones. Every control writes a
 * URL-synced store.
 */
import { useStore } from '@nanostores/vue';
import type { WritableAtom } from 'nanostores';
import { computed, ref, useId, watch } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { CITIZEN_SCIENCE_NAMES } from '~/lib/analyse/citizen-science';
import type { FilterGroupId } from '~/lib/filter-groups';
import { BASIS_LABELS, CONTINENT_LABELS, distance, MONTH_NAMES, MONTHS } from '~/lib/format';
import {
  BASIS_OF_RECORD,
  $basisOfRecord,
  $citizenScience,
  $continents,
  CONTINENTS,
  $dateRange,
  $exactTaxon,
  $hasPhoto,
  $hasSound,
  MAX_TAXA,
  $maxUncertainty,
  $months,
  monthsAllowed,
  $taxonKeys,
  UNCERTAINTY_STEPS_M,
} from '~/stores/explorer';
import { $mode } from '~/stores/mode';
import { markDone } from '~/stores/onboarding';
import { TAXON_GROUPS, toggleTaxa, type TaxonGroup } from '~/stores/taxon';
import IucnScale from './IucnScale.vue';
import PublisherPicker from './PublisherPicker.vue';
import RecorderPicker from './RecorderPicker.vue';
import TaxaPicker from './TaxaPicker.vue';
import TimeSlider from './TimeSlider.vue';
import WhenMenu from './WhenMenu.vue';

defineProps<{ group: FilterGroupId }>();

// Unique per instance: the rail and the sheet can both render a group.
const uniqueId = useId();
const mode = useStore($mode);

const isExactTaxon = useStore($exactTaxon);
const dateRange = useStore($dateRange);
const months = useStore($months);
const areMonthsAllowed = computed(() => monthsAllowed(dateRange.value));
const continents = useStore($continents);
// Analyse keeps only Where's location accuracy: its maps already cover the whole world.
const isAnalyse = computed(() => mode.value === 'analyse');
const maxUncertainty = useStore($maxUncertainty);
const basisOfRecord = useStore($basisOfRecord);
const hasPhoto = useStore($hasPhoto);
const hasSound = useStore($hasSound);
const citizenScience = useStore($citizenScience);
const taxonKeys = useStore($taxonKeys);

/** Whether every taxon of a quick-pick group is already in the What filter. */
const isGroupSelected = (taxonGroup: TaxonGroup) =>
  taxonGroup.taxa.every((taxon) => taxonKeys.value.includes(taxon.key));

/** Set when a group would take the What filter past MAX_TAXA. */
const isTaxaLimitReached = ref(false);

/** Adds or removes a quick-pick group's taxa, noting when the filter has no room for them. */
function toggleGroup(taxonGroup: TaxonGroup) {
  const result = toggleTaxa(taxonGroup.taxa);
  isTaxaLimitReached.value = result === 'full';
  if (result === 'added') markDone('group');
}
watch(taxonKeys, () => (isTaxaLimitReached.value = false));

/** Adds the value to a list store if absent, removes it if present, keeping the list in `sort` order. */
function toggleIn<T>(store: WritableAtom<T[]>, value: T, sort?: (left: T, right: T) => number) {
  const current = store.get();
  const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
  store.set(next.sort(sort));
}

// Setters for the stores, since Vue does not expose $-prefixed setup bindings to templates in dev mode.
const clearDates = () => $dateRange.set(null);
const toggleMonth = (month: number) => toggleIn($months, month, (left, right) => left - right);
const toggleContinent = (value: (typeof CONTINENTS)[number]) => toggleIn($continents, value);
const toggleBasis = (value: (typeof BASIS_OF_RECORD)[number]) => toggleIn($basisOfRecord, value);
const setSubspecies = (isIncluded: boolean) => $exactTaxon.set(!isIncluded);
const setPhoto = (isOn: boolean) => $hasPhoto.set(isOn);
const setSound = (isOn: boolean) => $hasSound.set(isOn);
const setCitizenScience = (isOn: boolean) => $citizenScience.set(isOn);

const ACCURACY_ANY = 'any';
const accuracyOptions = [
  { value: ACCURACY_ANY, label: 'Any' },
  ...UNCERTAINTY_STEPS_M.map((metres) => ({ value: String(metres), label: distance(metres) })),
];
/** Location accuracy as the segmented control's string value. */
const accuracy = computed({
  get: () => String(maxUncertainty.value ?? ACCURACY_ANY),
  set: (value) => $maxUncertainty.set(value === ACCURACY_ANY ? null : Number(value)),
});
</script>

<template>
  <div class="filter-group space-y-[1.375rem] text-sm">
    <template v-if="group === 'what'">
      <TaxaPicker />

      <fieldset>
        <legend class="filter-label">Groups</legend>
        <!-- Three across: the nine animal groups fill three rows, plants, mosses and fungi the fourth. -->
        <div class="grid grid-cols-3 gap-1">
          <button
            v-for="taxonGroup in TAXON_GROUPS"
            :key="taxonGroup.label"
            type="button"
            class="filter-key group-tile"
            :aria-pressed="isGroupSelected(taxonGroup)"
            @click="toggleGroup(taxonGroup)"
          >
            <svg
              viewBox="0 0 24 24"
              class="size-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path :d="taxonGroup.icon" />
            </svg>
            {{ taxonGroup.label }}
          </button>
        </div>
        <p v-if="isTaxaLimitReached" class="filter-hint" role="alert">
          Up to {{ MAX_TAXA }} taxa at once. Remove one to add this group.
        </p>
      </fieldset>

      <IucnScale />

      <ToggleSwitch
        label="Include subspecies"
        detail="Such as domestic dogs, filed under grey wolf"
        :model-value="!isExactTaxon"
        @update:model-value="setSubspecies"
      />
    </template>

    <template v-else-if="group === 'when'">
      <fieldset class="min-w-0">
        <legend class="filter-label dates flex w-full justify-between">
          Dates
          <button v-if="dateRange" type="button" class="link-btn" @click="clearDates">Clear</button>
        </legend>
        <TimeSlider>
          <template #label="{ live }"><WhenMenu :live="live" /></template>
        </TimeSlider>
      </fieldset>

      <fieldset
        :disabled="!areMonthsAllowed"
        :aria-describedby="areMonthsAllowed ? undefined : `${uniqueId}-months-hint`"
      >
        <legend class="filter-label">Months</legend>
        <div class="grid grid-cols-6 gap-1.5">
          <button
            v-for="(monthLabel, index) in MONTHS"
            :key="monthLabel"
            type="button"
            class="filter-key"
            :aria-pressed="months.includes(index + 1)"
            :aria-label="MONTH_NAMES[index]"
            @click="toggleMonth(index + 1)"
          >
            {{ monthLabel }}
          </button>
        </div>
        <p v-if="!areMonthsAllowed" :id="`${uniqueId}-months-hint`" class="filter-hint">
          Pick a range of a year or more to filter by month.
        </p>
      </fieldset>
    </template>

    <template v-else-if="group === 'where'">
      <fieldset v-if="!isAnalyse">
        <legend class="filter-label">Continent</legend>
        <div class="grid grid-cols-2 gap-x-4">
          <label v-for="continent in CONTINENTS" :key="continent" class="check-row">
            <input type="checkbox" :checked="continents.includes(continent)" @change="toggleContinent(continent)" />
            {{ CONTINENT_LABELS[continent] }}
          </label>
        </div>
      </fieldset>

      <div>
        <p class="filter-label" aria-hidden="true">Location accuracy</p>
        <SegmentedControl v-model="accuracy" class="accuracy" legend="Location accuracy" :options="accuracyOptions" />
        <p class="filter-hint">Hides records without a stated uncertainty.</p>
      </div>
    </template>

    <template v-else-if="group === 'how'">
      <PublisherPicker />
      <RecorderPicker />

      <fieldset>
        <legend class="filter-label">Record type</legend>
        <label v-for="recordBasis in BASIS_OF_RECORD" :key="recordBasis" class="check-row">
          <input type="checkbox" :checked="basisOfRecord.includes(recordBasis)" @change="toggleBasis(recordBasis)" />
          {{ BASIS_LABELS[recordBasis] }}
        </label>
      </fieldset>

      <div class="filter-switches">
        <ToggleSwitch
          label="Has a photo"
          detail="Records with at least one picture"
          :model-value="hasPhoto"
          @update:model-value="setPhoto"
        />
        <ToggleSwitch
          label="Has a sound"
          detail="Kept as well as photo records when both are on"
          :model-value="hasSound"
          @update:model-value="setSound"
        />
        <!-- Analyse sets its sources in its own settings. -->
        <ToggleSwitch
          v-if="!isAnalyse"
          label="Citizen science only"
          :detail="`Shared by the public through ${CITIZEN_SCIENCE_NAMES}`"
          :model-value="citizenScience"
          @update:model-value="setCitizenScience"
        />
      </div>
    </template>
  </div>
</template>

<style scoped>
.filter-label.dates {
  font-size: 0.75rem;
  color: var(--text-muted);
}
.link-btn {
  font-weight: 400;
}
.link-btn:hover {
  color: var(--text);
  text-decoration: underline;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  min-height: 2.25rem;
  /* Pulled out by its padding, so the box lines up with the heading and the hover fill clears it. */
  margin: 0 -0.5rem;
  padding: 0 0.5rem;
  border-radius: var(--radius);
  color: var(--text-muted);
  cursor: pointer;
}
.check-row:hover {
  color: var(--text);
  background: var(--surface-2);
}
.check-row:has(:checked) {
  color: var(--text);
}
.check-row input {
  display: grid;
  place-content: center;
  flex-shrink: 0;
  width: 1rem;
  height: 1rem;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-sm);
  appearance: none;
  cursor: pointer;
}
.check-row input:checked {
  border-color: var(--accent);
  background: var(--accent);
}
/* The tick: two borders of a turned box, so it takes the theme's colour. */
.check-row input:checked::after {
  content: '';
  width: 0.3125rem;
  height: 0.5625rem;
  margin-top: -0.125rem;
  border: solid var(--accent-contrast);
  border-width: 0 2px 2px 0;
  rotate: 45deg;
}

.group-tile {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
  min-width: 0;
  padding: 0 0.375rem;
  font-size: 0.75rem;
}
.group-tile[aria-pressed='true'] svg {
  color: var(--accent);
}

/* Equal steps across the whole width. */
.accuracy {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  width: 100%;
  text-align: center;
  font-size: 0.75rem;
}
.accuracy :deep(label) {
  padding-inline: 0;
}
</style>
