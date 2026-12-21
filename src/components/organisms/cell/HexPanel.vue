<script setup lang="ts">
/**
 * Results for the selected cell, or for every record the filters match when no cell is selected:
 * a stats strip, Species and Records tabs, and a foot hinting that the arrow keys step through the open list's rows.
 * It fills a flush panel: the stats, tabs, search and bar stay put and only the list scrolls.
 * It is the `results` size container, so the stats can fold to one line when the panel is short (a half bottom sheet),
 * and contains layout, so the filter and sort menus' phone layer (`fixed`) fills the panel rather than the screen.
 * On touch screens the arrow-key foot is hidden, and on sheets the tabs split the width at full touch height.
 * Each tab's search band holds a group (class) filter, which both tabs share, and the records tab's sort too.
 * Near me passes its own `area` and `tabStore`, its radius menu in the `band-actions` slot and its own `empty` state,
 * and hears the area's record count through `summarised` for the header's summary.
 */
import { useStore } from '@nanostores/vue';
import type { WritableAtom } from 'nanostores';
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import PanelFoot from '~/components/atoms/PanelFoot.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import FilterMenu, { type FilterChoice } from '~/components/molecules/FilterMenu.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import SortMenu from '~/components/molecules/SortMenu.vue';
import ResultsStats from '~/components/molecules/ResultsStats.vue';
import { useHexSummary } from '~/composables/useHexSummary';
import type { OccurrenceFilter } from '~/lib/gbif';
import type { ListSort, SortField } from '~/lib/list-sort';
import type { SpeciesRow } from '~/lib/species/groups';
import { loadSpeciesManifest } from '~/lib/species/links';
import { $hexTab, $openRecord, $panel, $selectedHex } from '~/stores/explorer';
import { $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { replaceTaxa } from '~/stores/taxon';
import HexRecords, { type RecordSortField } from './HexRecords.vue';
import ResultsSpeciesList from './ResultsSpeciesList.vue';

type Tab = 'species' | 'records';
const RECORD_SORTS: readonly SortField<RecordSortField>[] = [
  { value: 'date', label: 'Date', ascending: 'Oldest', descending: 'Newest', startsDescending: true },
  { value: 'name', label: 'Name', ascending: 'A to Z', descending: 'Z to A', startsDescending: false },
];

const props = defineProps<{
  /** Another area to list instead of the selected cell's (or all results). */
  area?: OccurrenceFilter | null;
  /** Where the open tab is kept, the results panel's by default. */
  tabStore?: WritableAtom<Tab>;
}>();
const emit = defineEmits<{ summarised: [count: number | null, hasFailed: boolean] }>();

const resultsFilter = useStore($resultsFilter);
const hasOwnArea = props.area !== undefined;
const area = computed(() => (hasOwnArea ? (props.area ?? null) : resultsFilter.value));
const summary = useHexSummary(area);
const { loading, error, count, speciesTotal, recent, species, classes, group, reload } = summary;
watch([count, error], () => emit('summarised', count.value, error.value !== null), { immediate: true });
const geometry = useStore($hexGeometry);
const hex = useStore($selectedHex);
const isFindingCell = computed(() => !hasOwnArea && hex.value !== null && !geometry.value);
const tabStore = props.tabStore ?? $hexTab;
onMounted(() => void loadSpeciesManifest());

// A link or reload with a record open opens the records on it.
if ($openRecord.get() !== null) tabStore.set('records');
const storedTab = useStore(tabStore);
const tab = computed<Tab>({ get: () => storedTab.value, set: (next) => tabStore.set(next) });
watch(tab, (mode) => mode === 'species' && $openRecord.set(null));

const selectedSpecies = shallowRef<SpeciesRow | null>(null);
/** The species the records tab lists, or '' for all. */
const recordsSpecies = ref<number | ''>('');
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
  () => {
    selectedSpecies.value = null;
    // HexRecords clears its own pick only while mounted; on the Species tab it isn't.
    recordsSpecies.value = '';
  },
);

const TABS: readonly PanelTab<Tab>[] = [
  { value: 'species', label: 'Species' },
  { value: 'records', label: 'Records' },
];

/** Switches to the records tab, listing one species. */
function seeRecordsOf(row: SpeciesRow) {
  recordsSpecies.value = row.key;
  tabStore.set('records');
}

/** Filters the map to one species and tucks the panel away, so the map it was filtered for is in view. */
function showSpecies(row: SpeciesRow) {
  replaceTaxa({ key: row.key, scientificName: row.scientificName, rank: 'SPECIES' });
  $panel.set('none');
}
</script>

<template>
  <div v-if="isFindingCell" class="px-4 py-3" role="status" aria-label="Finding the selected cell">
    <SkeletonBlock height="1.875rem" width="50%" />
    <p class="mt-1 text-sm text-subtle">Finding the selected cell on the map…</p>
  </div>

  <div v-else class="hex-panel flex min-h-0 flex-1 flex-col [container:results/size] [contain:layout]">
    <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
      {{
        error === 'unavailable'
          ? 'GBIF is busy right now, so this cell could not be summarised.'
          : 'This cell could not be summarised.'
      }}
    </InlineAlert>

    <template v-else>
      <ResultsStats :count="count" :species-total="speciesTotal" :recent="recent" />

      <div v-if="!loading && count === 0" class="flex min-h-0 flex-1 flex-col">
        <!-- The controls stay as a preview of what records would unlock; all but the radius are off, as there is nothing to act on. -->
        <div class="opacity-60" inert>
          <PanelTabs v-model="tab" :tabs="TABS" label="Results" id-prefix="results-empty" />
        </div>
        <div class="px-4">
          <SearchInput
            model-value=""
            :placeholder="tab === 'species' ? 'Search species' : 'Search records'"
            aria-label="Search"
            strip
            disabled
          >
            <template #trailing>
              <slot name="band-actions" />
              <FilterMenu v-model="group" v-bind="groupFilter" disabled />
            </template>
          </SearchInput>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto">
          <slot name="empty">
            <p class="m-4 rounded-md bg-surface-2 p-3 text-sm text-muted">
              No records match the current filters here. Try widening the year range or removing a filter.
            </p>
          </slot>
        </div>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <PanelTabs v-model="tab" :tabs="TABS" label="Results" id-prefix="results" />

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
            :is-loading="loading || (summary.isLoadingMore.value && !species.length)"
            :has-more="summary.hasMoreSpecies.value"
            :is-loading-more="summary.isLoadingMore.value"
            :more-error="summary.moreError.value"
            :selected-key="selectedSpecies?.key ?? null"
            @select="selectedSpecies = $event"
            @show="showSpecies"
            @records="seeRecordsOf"
            @more="summary.loadMoreSpecies"
          >
            <template #search-actions>
              <slot name="band-actions" />
              <FilterMenu v-model="group" v-bind="groupFilter" :disabled="loading" />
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
            :filter="area"
            fill
            search-placeholder="Search records"
            palette
          >
            <template #search-actions>
              <slot name="band-actions" />
              <SortMenu v-model="recordSort" label="Sort records" :fields="RECORD_SORTS" :disabled="loading" />
              <FilterMenu v-model="group" v-bind="groupFilter" :disabled="loading" />
            </template>
          </HexRecords>
        </div>
      </div>

      <PanelFoot>
        <template #hints>
          <span class="hint">
            <KeyHint keys="↑↓" aria-hidden="true" />
            <span aria-hidden="true">to browse</span>
            <span class="sr-only">Up and down arrows move between results</span>
          </span>
        </template>
      </PanelFoot>
    </template>
  </div>
</template>
