<script setup lang="ts">
/**
 * Analyse's settings, for both views: a closed row that opens to one card, a row per setting. The years included,
 * the sources (every record, or citizen science alone), the measure (records, or adjusted for recording effort) and
 * the fewest records a hexagon needs to be drawn apply to Migration and Spread, as does how fast Play steps through the bars; on Spread, the map draws
 * first records or a heat map, and counts every year up to the one picked or each year alone. The bars follow the
 * same settings as the map.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, useId } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import { RECORD_MEASURES, type RecordMeasure } from '~/lib/analyse/effort';
import { CITIZEN_SCIENCE_DATASETS } from '~/lib/analyse/citizen-science';
import { PLAYBACK_SPEED_NAMES, PLAYBACK_SPEEDS, type PlaybackSpeed } from '~/lib/analyse/timeline';
import {
  $analyseCitizenScience,
  $analyseGroup,
  $analyseMeasure,
  $analyseMinRecords,
  $analysePlayback,
  $analyseView,
  $spreadHeat,
  $spreadYearOnly,
} from '~/stores/analyse';
import AnalyseYearsRange from './AnalyseYearsRange.vue';

/** Every year up to the one picked, added together, or each year on its own. */
const YEAR_OPTIONS = [
  { value: 'upto', label: 'Cumulative' },
  { value: 'only', label: 'Year by year' },
] as const;

const PLAYBACK_OPTIONS = PLAYBACK_SPEED_NAMES.map((speed) => ({ value: speed, label: PLAYBACK_SPEEDS[speed].label }));

const SOURCE_OPTIONS = [
  { value: 'all', label: 'All records' },
  { value: 'citizen', label: 'Citizen science' },
] as const;

/** The citizen science platforms by name, for the Sources tip ("eBird, iNaturalist … and iSpot"). */
const CITIZEN_SCIENCE_NAMES = CITIZEN_SCIENCE_DATASETS.map((dataset) => dataset.name)
  .join(', ')
  .replace(/, ([^,]*)$/, ' and $1');

const MAP_OPTIONS = [
  { value: 'first', label: 'First records' },
  { value: 'heat', label: 'Heat map' },
] as const;

const isHeat = useStore($spreadHeat);
const measure = useStore($analyseMeasure);
const view = useStore($analyseView);
/** Spread's first-records map has no measure: each cell is reached or not. */
const isMeasureOff = computed(() => view.value === 'spread' && !isHeat.value);
const isYearOnly = useStore($spreadYearOnly);
const group = useStore($analyseGroup);

const isCitizenScience = useStore($analyseCitizenScience);
const sources = computed({
  get: () => (isCitizenScience.value ? 'citizen' : 'all'),
  set: (value: 'all' | 'citizen') => $analyseCitizenScience.set(value === 'citizen'),
});

const playback = useStore($analysePlayback);
const playbackModel = computed({
  get: () => playback.value,
  set: (value: PlaybackSpeed) => $analysePlayback.set(value),
});

const mapShows = computed({
  get: () => (isHeat.value ? 'heat' : 'first'),
  set: (value: 'first' | 'heat') => $spreadHeat.set(value === 'heat'),
});
const yearsShown = computed({
  get: () => (isYearOnly.value ? 'only' : 'upto'),
  set: (value: 'only' | 'upto') => $spreadYearOnly.set(value === 'only'),
});

/** Each measure's name in the list. */
const measureLabels = computed((): Record<RecordMeasure, string> => ({
  none: 'Records',
  group: `Share of ${group.value?.name ?? 'group'} records`,
  world: 'Per million records',
  species: 'Share of its records',
}));

/** Sets the measure from the list. */
const setMeasure = (event: Event) => $analyseMeasure.set((event.target as HTMLSelectElement).value as RecordMeasure);

const minRecords = useStore($analyseMinRecords);

/** Stores what's typed once it is a whole number from 1; a blank or half-typed field waits. */
function setMinRecords(event: Event) {
  const count = Number((event.target as HTMLInputElement).value);
  if (Number.isInteger(count) && count >= 1) $analyseMinRecords.set(count);
}

/** Leaving the field shows the stored value again, so a blank field never sits there looking set. */
function showMinRecords(event: Event) {
  (event.target as HTMLInputElement).value = String(minRecords.value);
}

const isOpen = ref(false);
const bodyId = useId();
const measureId = useId();
const minRecordsId = useId();
</script>

<template>
  <div class="rounded-md border border-border text-[0.8125rem]">
    <button
      type="button"
      class="flex h-10 w-full items-center gap-2 px-3"
      :aria-expanded="isOpen"
      :aria-controls="bodyId"
      @click="isOpen = !isOpen"
    >
      <UiIcon name="sliders" class="text-muted" />
      <span class="font-medium">Settings</span>
      <span class="ml-auto text-muted">{{ isOpen ? 'Done' : 'Change' }}</span>
      <UiIcon name="chevron-down" class="chevron text-muted" :class="{ 'is-open': isOpen }" />
    </button>

    <div v-show="isOpen" :id="bodyId" class="divide-y divide-border border-t border-border">
      <AnalyseYearsRange class="px-3 pt-2.5 pb-3" />

      <div class="setting-row">
        <span class="setting-label">
          Sources
          <InfoTip label="About the sources">
            Citizen science keeps only records the public shared through {{ CITIZEN_SCIENCE_NAMES }}, leaving out museum
            collections, surveys and other projects. GBIF doesn't mark records as citizen science, so these are the
            biggest such platforms it holds.
          </InfoTip>
        </span>
        <SegmentedControl v-model="sources" legend="Sources" :options="SOURCE_OPTIONS" class="setting-toggle" />
      </div>

      <div v-if="view === 'spread'" class="setting-row">
        <span class="setting-label">
          Map
          <InfoTip label="About the map">
            First records shades each cell by whether it was first recorded in the year or before. The heat map shades
            each cell by its records.
          </InfoTip>
        </span>
        <SegmentedControl v-model="mapShows" legend="Map shows" :options="MAP_OPTIONS" class="setting-toggle" />
      </div>

      <div class="setting-row" :class="{ 'is-off': isMeasureOff }">
        <span class="setting-label">
          <label :for="measureId">Measure</label>
          <InfoTip label="About the measure">
            What the map and the bars show. More records can mean more people looking rather than more of the species,
            so the shares and the rate set its records against a baseline: its group's records, every species' records,
            or its own records, in each year on Spread and each month on Migration.
          </InfoTip>
        </span>
        <div class="relative min-w-0 flex-1 basis-40">
          <select :id="measureId" class="measure-select" :value="measure" :disabled="isMeasureOff" @change="setMeasure">
            <option
              v-for="value in RECORD_MEASURES"
              :key="value"
              :value="value"
              :disabled="value === 'group' && !group"
            >
              {{ measureLabels[value] }}
            </option>
          </select>
          <UiIcon name="chevron-down" class="measure-chevron" />
        </div>
      </div>

      <div class="setting-row">
        <span class="setting-label">
          <label :for="minRecordsId">Fewest records</label>
          <InfoTip label="About the fewest records">
            Hexagons with fewer records than this aren't drawn, so a stray record or two doesn't paint the map. On
            Spread's first-records map, a cell counts from the year its records reach this number.
          </InfoTip>
        </span>
        <input
          :id="minRecordsId"
          type="number"
          inputmode="numeric"
          min="1"
          step="1"
          :value="minRecords"
          class="min-records-input"
          @input="setMinRecords"
          @blur="showMinRecords"
        />
      </div>

      <div v-if="view === 'spread'" class="setting-row">
        <span class="setting-label">
          Count
          <InfoTip label="About the count">
            Cumulative adds up every year to the one picked, so the map and bars build as you move through the years.
            Year by year shows only the records from the year picked.
          </InfoTip>
        </span>
        <SegmentedControl v-model="yearsShown" legend="Count" :options="YEAR_OPTIONS" class="setting-toggle" />
      </div>

      <div class="setting-row">
        <span class="setting-label">
          Playback
          <InfoTip label="About playback">
            How fast Play moves to the next bar: every 2 seconds, every second or every half second. It still waits for
            the map to draw each step, so a slow connection can hold it back.
          </InfoTip>
        </span>
        <SegmentedControl
          v-model="playbackModel"
          legend="Playback speed"
          :options="PLAYBACK_OPTIONS"
          class="setting-toggle"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.chevron {
  transition: transform var(--dur) var(--ease);
}
.chevron.is-open {
  transform: rotate(180deg);
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem 0.75rem;
  padding: 0.5rem 0.75rem;
}
.setting-label {
  display: inline-flex;
  align-items: center;
  gap: 0.125rem;
  font-weight: 500;
  white-space: nowrap;
}
.setting-toggle {
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
/* Stays in place when off, so the card doesn't jump as the map switches. */
.is-off .measure-select,
.is-off .measure-chevron {
  opacity: 0.5;
}
.measure-select {
  width: 100%;
  height: 2rem;
  padding: 0 2rem 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.75rem;
  /* The native arrow ignores padding in Safari, so it is drawn by .measure-chevron instead. */
  appearance: none;
}
.min-records-input {
  width: 5rem;
  height: 2rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.min-records-input:hover,
.measure-select:enabled:hover {
  border-color: var(--border-strong);
}
.min-records-input:focus-visible,
.measure-select:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
.measure-chevron {
  position: absolute;
  top: 50%;
  right: 0.625rem;
  translate: 0 -50%;
  color: var(--text-muted);
  pointer-events: none;
}
@media (pointer: coarse) {
  .measure-select,
  .min-records-input {
    height: 2.75rem;
  }
  .setting-toggle :deep(label) {
    padding-block: 0.625rem;
  }
}
</style>
