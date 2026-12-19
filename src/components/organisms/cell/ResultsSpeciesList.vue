<script setup lang="ts">
/**
 * The results panel's species tab: a name search, the species most recorded first, and a button for
 * the next page. The search stays put while the rows scroll in their own box, which fills the space
 * left. Photos, and names the baked index lacked, are looked up as rows come into view.
 * Search matches the loaded rows by name, plus species further down the list that the shared name
 * search finds in the area. `sort` orders them by record count or name, either way, and the `search-actions` slot sits in the
 * search band, for the sort and filter buttons.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import { useCellNameSearch } from '~/composables/useCellNameSearch';
import { useRowDetails } from '~/composables/useRowDetails';
import { normalise } from '~/lib/data/name-index';
import type { OccurrenceFilter, UiErrorKind } from '~/lib/gbif';
import { sortedByName, type ListSort } from '~/lib/list-sort';
import type { SpeciesRow } from '~/lib/species/groups';
import { $speciesManifest, speciesPath } from '~/lib/species/links';
import { debounce } from '~/lib/util/debounce';
import ResultsSpeciesRow from './ResultsSpeciesRow.vue';

/** What the rows can be sorted by. */
export type SpeciesSortField = 'records' | 'name';

const props = defineProps<{
  rows: readonly SpeciesRow[];
  /** The area listed: it names the data set and bounds the name search. */
  area: OccurrenceFilter | null;
  // shortcut: any sort but most records first sorts only the pages loaded so far (GBIF's facets rank by count, most
  // first, alone); fine while a page holds most of a cell's species, revisit if people page far with one on.
  sort: ListSort<SpeciesSortField>;
  isLoading: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  moreError: UiErrorKind | null;
  selectedKey: number | null;
}>();
const emit = defineEmits<{ select: [row: SpeciesRow]; show: [row: SpeciesRow]; more: [] }>();

/** How long scrolling must pause before rows in view are looked up. */
const IN_VIEW_SETTLE_MS = 150;
/** Rows this far below the fold count as in view, so they're ready as they scroll in. */
const IN_VIEW_MARGIN = '0px 0px 120px 0px';

const manifest = useStore($speciesManifest);
const searchId = useId();
const query = ref('');
const list = ref<HTMLElement>();
const scroller = ref<HTMLElement>();
const inView = ref(new Set<number>());
const broken = ref(new Set<number>());

const nameSearch = useCellNameSearch({ query, species: () => props.rows, area: () => props.area });
const matchingRows = computed(() => {
  const needle = normalise(query.value);
  if (!needle) return props.rows;
  const matches = props.rows.filter((row) => matchesQuery(row, needle));
  return [...matches, ...nameSearch.outside.value];
});
const shownRows = computed(() => {
  const { field, isDescending } = props.sort;
  if (field === 'name') return sortedByName(matchingRows.value, displayName, isDescending);
  return isDescending ? matchingRows.value : [...matchingRows.value].reverse();
});
// The matching rows in any order, so names arriving (which reorder them by name) never start another lookup.
const details = useRowDetails({
  rows: () => matchingRows.value,
  dataset: () => JSON.stringify(props.area),
  inView,
  needAllNames: () => !!query.value.trim(),
});
const isSearching = computed(() => !!query.value.trim() && (details.isLoadingNames.value || nameSearch.loading.value));
const mostRecords = computed(() => Math.max(1, ...props.rows.map((row) => row.records)));

/** The name to show for a row: its common name, else its scientific name. */
function displayName(row: SpeciesRow) {
  return details.commonName(row) ?? details.sciName(row);
}

/** The row with the names looked up since it loaded, for the panel's actions. */
function withNames(row: SpeciesRow): SpeciesRow {
  const commonName = details.commonName(row);
  return { ...row, scientificName: details.sciName(row), ...(commonName && { commonName }) };
}

/** Whether a row's names contain the typed text, or the shared name search matched it. */
function matchesQuery(row: SpeciesRow, needle: string) {
  if (nameSearch.matchedKeys.value.has(row.key)) return true;
  return normalise(`${details.commonName(row) ?? ''} ${details.sciName(row)}`).includes(needle);
}

/** The row's photo, unless it failed to load. */
function photoOf(row: SpeciesRow) {
  return broken.value.has(row.key) ? undefined : details.photoOf(row);
}

// Settles after scrolling pauses, so rows flicked past aren't looked up.
const settleInView = debounce((keys: Set<number>) => (inView.value = keys), IN_VIEW_SETTLE_MS);
let intersecting = new Set<number>();
let observer: IntersectionObserver | undefined;

/** Notes rows coming on and off screen. */
function onIntersect(entries: IntersectionObserverEntry[]) {
  for (const entry of entries) {
    const key = Number((entry.target as HTMLElement).dataset['key']);
    if (entry.isIntersecting) intersecting.add(key);
    else intersecting.delete(key);
  }
  settleInView(new Set(intersecting));
}

/** Watches the rows now on the page. */
function observeRows() {
  observer?.disconnect();
  observer ??= new IntersectionObserver(onIntersect, { rootMargin: IN_VIEW_MARGIN });
  intersecting = new Set();
  for (const row of list.value?.querySelectorAll<HTMLElement>('li[data-key]') ?? []) observer.observe(row);
}

watch([shownRows, list], () => void nextTick(observeRows), { immediate: true });
watch(
  () => JSON.stringify(props.area),
  () => {
    query.value = '';
    broken.value = new Set();
    scroller.value?.scrollTo({ top: 0 });
  },
);
onBeforeUnmount(() => {
  observer?.disconnect();
  settleInView.cancel();
});

const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
const lightboxRow = shallowRef<SpeciesRow | null>(null);
const lightboxPhotos = computed(() => {
  const photo = lightboxRow.value && photoOf(lightboxRow.value);
  return photo ? [photo] : [];
});

/** Opens the lightbox on a row's photo, once it has it as a prop. */
async function enlarge(row: SpeciesRow) {
  lightboxRow.value = row;
  await nextTick();
  lightbox.value?.open(0);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <label :for="searchId" class="sr-only">Search species</label>
    <SearchInput
      :id="searchId"
      v-model="query"
      placeholder="Search species"
      strip
      :disabled="isLoading"
      :loading="isSearching"
    >
      <template v-if="$slots['search-actions']" #trailing><slot name="search-actions" /></template>
    </SearchInput>

    <ListSkeleton v-if="isLoading && !rows.length" class="pt-3" label="Loading species" fill />
    <p v-else-if="query.trim() && !shownRows.length && !isSearching" class="pt-3 text-sm text-muted">
      No species here match “{{ query.trim() }}”.
    </p>

    <div v-else ref="scroller" class="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-3 pt-1.5">
      <ul ref="list" aria-label="Species">
        <ResultsSpeciesRow
          v-for="row in shownRows"
          :key="row.key"
          :data-key="row.key"
          :name="displayName(row)"
          :scientific-name="
            details.commonName(row) || details.pendingCommonName(row) ? details.sciName(row) : undefined
          "
          :records="row.records"
          :most-records="mostRecords"
          :photo="photoOf(row)"
          :is-photo-pending="details.pendingPhoto(row)"
          :is-name-pending="details.pendingName(row)"
          :is-common-name-pending="details.pendingCommonName(row)"
          :is-selected="row.key === selectedKey"
          @select="emit('select', withNames(row))"
          @show="emit('show', withNames(row))"
          @enlarge="enlarge(row)"
          @photo-broken="broken = new Set(broken).add(row.key)"
        />
      </ul>

      <InlineAlert v-if="moreError" class="mx-2.5 mt-2" :kind="moreError" @retry="emit('more')"
        >More species could not be loaded.</InlineAlert
      >
      <button
        v-else-if="hasMore && !query.trim() && rows.length"
        type="button"
        class="mx-2.5 mt-2 w-[calc(100%-1.25rem)] rounded-md border border-border py-2 text-sm text-muted hover:border-accent hover:text-text"
        :aria-busy="isLoadingMore"
        @click="emit('more')"
      >
        {{ isLoadingMore ? 'Loading species…' : 'More species' }}
      </button>
    </div>

    <PhotoLightbox
      ref="lightbox"
      :images="lightboxPhotos"
      :taxon="lightboxRow ? { key: lightboxRow.key, rank: 'SPECIES' } : undefined"
      :name="lightboxRow ? displayName(lightboxRow) : ''"
      :href="lightboxRow ? speciesPath(lightboxRow.key, manifest) : undefined"
    />
  </div>
</template>
