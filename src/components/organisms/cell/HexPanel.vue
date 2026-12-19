<script setup lang="ts">
/**
 * Results for the selected cell, or for every record the filters match when no cell is selected:
 * a stats strip, Species and Records tabs, and an action bar for the selected species or open record.
 * It fills a flush panel: the stats, tabs, search and bar stay put and only the list scrolls.
 * Each tab's search band holds its sort and a group (class) filter, which both tabs share.
 * While the panel has focus, ⌘K / Ctrl+K opens the actions menu.
 */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ActionBar from '~/components/molecules/ActionBar.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import FilterMenu, { type FilterChoice } from '~/components/molecules/FilterMenu.vue';
import SortMenu from '~/components/molecules/SortMenu.vue';
import ResultsStats from '~/components/molecules/ResultsStats.vue';
import { useHexSummary } from '~/composables/useHexSummary';
import { compact } from '~/lib/format';
import type { Occurrence } from '~/lib/gbif';
import type { ListSort, SortField } from '~/lib/list-sort';
import type { SpeciesRow } from '~/lib/species/groups';
import { loadSpeciesManifest } from '~/lib/species/links';
import { $hexTab, $openRecord, $selectedHex } from '~/stores/explorer';
import { $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import HexRecords, { type RecordSortField } from './HexRecords.vue';
import ResultsSpeciesList, { type SpeciesSortField } from './ResultsSpeciesList.vue';
import { useResultsActions } from './useResultsActions';

type Tab = 'species' | 'records';
const TABS: readonly Tab[] = ['species', 'records'];
const TAB_STEP_KEYS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
const NAME_FIELD = { label: 'Name', ascending: 'A to Z', descending: 'Z to A', startsDescending: false };
const SPECIES_SORTS: readonly SortField<SpeciesSortField>[] = [
  { value: 'records', label: 'Number of records', ascending: 'Fewest', descending: 'Most', startsDescending: true },
  { ...NAME_FIELD, value: 'name' },
];
const RECORD_SORTS: readonly SortField<RecordSortField>[] = [
  { value: 'date', label: 'Date', ascending: 'Oldest', descending: 'Newest', startsDescending: true },
  { ...NAME_FIELD, value: 'name' },
];

const summary = useHexSummary();
const { loading, error, count, speciesTotal, months, species, classes, group, reload } = summary;
const area = useStore($resultsFilter);
const geometry = useStore($hexGeometry);
const hex = useStore($selectedHex);
onMounted(() => void loadSpeciesManifest());

// A link or reload with a record open opens the records on it.
if ($openRecord.get() !== null) $hexTab.set('records');
const tab = useStore($hexTab);
watch(tab, (mode) => mode === 'species' && $openRecord.set(null));

const selectedSpecies = shallowRef<SpeciesRow | null>(null);
const openRecord = shallowRef<Occurrence | null>(null);
/** The species the records tab lists, or '' for all. */
const recordsSpecies = ref<number | ''>('');
const isMenuOpen = ref(false);
const speciesSort = ref<ListSort<SpeciesSortField>>({ field: 'records', isDescending: true });
const recordSort = ref<ListSort<RecordSortField>>({ field: 'date', isDescending: true });
const groupChoices = computed<FilterChoice<number | null>[]>(() => [
  { value: null, label: 'All groups', ...(count.value !== null && { count: count.value }) },
  ...classes.value.map((classGroup) => ({
    value: classGroup.key,
    label: classGroup.common ?? classGroup.name,
    count: classGroup.records,
  })),
]);
/** The group filter's props, the same on both tabs. */
const groupFilter = computed(() => ({
  label: 'Filter by group',
  placeholder: 'Search groups',
  noMatchText: 'No groups match',
  choices: groupChoices.value,
}));
watch(
  () => JSON.stringify(area.value),
  () => (selectedSpecies.value = null),
);

const subject = useResultsActions({
  tab,
  selectedSpecies,
  openRecord,
  speciesName: (row) => row.commonName ?? row.scientificName,
  seeRecordsOf: (row) => {
    recordsSpecies.value = row.key;
    $hexTab.set('records');
  },
});

const tabCounts = computed<Record<Tab, number | null>>(() => ({ species: speciesTotal.value, records: count.value }));

/** Arrow keys move between the tabs, as ARIA tabs do. */
function onTabKey(event: KeyboardEvent) {
  const delta = TAB_STEP_KEYS[event.key];
  if (!delta) return;
  event.preventDefault();
  const next = TABS[(TABS.indexOf(tab.value) + delta + TABS.length) % TABS.length]!;
  $hexTab.set(next);
  (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`#results-tab-${next}`)?.focus();
}

/** ⌘K / Ctrl+K opens the actions menu, while there is something to act on. */
function onPanelKey(event: KeyboardEvent) {
  const isMenuShortcut = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
  if (!isMenuShortcut || !subject.value) return;
  event.preventDefault();
  isMenuOpen.value = !isMenuOpen.value;
}

/** Enter on a species row runs the bar's main action for it. */
function showSpecies(row: SpeciesRow) {
  selectedSpecies.value = row;
  subject.value?.primary.run();
}
</script>

<template>
  <div v-if="hex && !geometry" class="px-4 py-3" role="status" aria-label="Finding the selected cell">
    <SkeletonBlock height="1.875rem" width="50%" />
    <p class="mt-1 text-sm text-subtle">Finding the selected cell on the map…</p>
  </div>

  <div v-else class="hex-panel flex min-h-0 flex-1 flex-col" @keydown="onPanelKey">
    <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
      {{
        error === 'unavailable'
          ? 'GBIF is busy right now, so this cell could not be summarised.'
          : 'This cell could not be summarised.'
      }}
    </InlineAlert>

    <template v-else>
      <ResultsStats :count="count" :species-total="speciesTotal" :months="months" />

      <p v-if="!loading && count === 0" class="m-4 rounded-md bg-surface-2 p-3 text-sm text-muted">
        No records match the current filters here. Try widening the year range or removing a filter.
      </p>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <div
          role="tablist"
          aria-label="Results"
          class="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2.5"
          @keydown="onTabKey"
        >
          <button
            v-for="mode in TABS"
            :id="`results-tab-${mode}`"
            :key="mode"
            role="tab"
            type="button"
            :aria-selected="tab === mode"
            :aria-controls="`results-panel-${mode}`"
            :tabindex="tab === mode ? 0 : -1"
            class="flex h-[1.875rem] items-center gap-2 rounded-md px-2.5 text-[0.8125rem]"
            :class="tab === mode ? 'bg-surface-3 text-text' : 'text-muted hover:bg-surface-2 hover:text-text'"
            @click="$hexTab.set(mode)"
          >
            {{ mode === 'species' ? 'Species' : 'Records' }}
            <span v-if="tabCounts[mode] !== null" class="text-xs text-subtle tabular-nums">
              {{ compact(tabCounts[mode]!) }}
            </span>
          </button>
        </div>

        <div
          v-if="tab === 'species'"
          id="results-panel-species"
          class="flex min-h-0 flex-1 flex-col px-4"
          role="tabpanel"
          aria-labelledby="results-tab-species"
        >
          <ResultsSpeciesList
            :rows="species"
            :area="area"
            :sort="speciesSort"
            :is-loading="loading || (summary.isLoadingMore.value && !species.length)"
            :has-more="summary.hasMoreSpecies.value"
            :is-loading-more="summary.isLoadingMore.value"
            :more-error="summary.moreError.value"
            :selected-key="selectedSpecies?.key ?? null"
            @select="selectedSpecies = $event"
            @show="showSpecies"
            @more="summary.loadMoreSpecies"
          >
            <template #search-actions>
              <SortMenu v-model="speciesSort" label="Sort species" :fields="SPECIES_SORTS" />
              <FilterMenu v-model="group" v-bind="groupFilter" />
            </template>
          </ResultsSpeciesList>
        </div>
        <div
          v-else
          id="results-panel-records"
          class="flex min-h-0 flex-1 flex-col px-4"
          role="tabpanel"
          aria-labelledby="results-tab-records"
        >
          <HexRecords
            v-model:species-key="recordsSpecies"
            v-model:sort="recordSort"
            :species="species"
            :class-key="group"
            fill
            search-placeholder="Search records"
            palette
            @open-record="openRecord = $event"
          >
            <template #search-actions>
              <SortMenu v-model="recordSort" label="Sort records" :fields="RECORD_SORTS" />
              <FilterMenu v-model="group" v-bind="groupFilter" />
            </template>
          </HexRecords>
        </div>
      </div>

      <ActionBar
        v-model:menu-open="isMenuOpen"
        :subject="subject?.name ?? null"
        :primary="subject?.primary ?? null"
        :actions="subject?.actions ?? []"
        :empty-hint="tab === 'species' ? 'Pick a species to act on it' : 'Open a record to act on it'"
      />
    </template>
  </div>
</template>
