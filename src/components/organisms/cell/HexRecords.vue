<script setup lang="ts">
/**
 * Individual records in the selected cell (or all results), a page at a time by date (newest first, or oldest), as a
 * table with a short record type code (FOS, SPE…; the full type on hover). A row expands to its photo (opening a
 * lightbox of all its photos) and details. `sort` lists them by date (GBIF's GraphQL search sorts, REST's doesn't)
 * or by name. A species filter narrows the list, as does `classKey`. Pass `filter` to list another area's records
 * (near me) instead of the selected cell's. The `search-actions` slot sits in the species box's band, for the sort
 * and filter buttons.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { useScrollFade } from '~/composables/useScrollFade';
import { compact } from '~/lib/format';
import {
  MAX_DATED_RECORDS,
  searchOccurrencesByDate,
  usableImages,
  type DateOrder,
  type Occurrence,
  type OccurrenceFilter,
  type UsableImage,
} from '~/lib/gbif';
import { recordPlace } from '~/lib/map/recordPlace';
import { aboutKey } from '~/lib/record-fields';
import { sortedByName, type ListSort } from '~/lib/list-sort';
import type { SpeciesRow } from '~/lib/species/groups';
import { $speciesManifest, speciesPath } from '~/lib/species/links';
import { $resultsFilter } from '~/stores/filters';
import { $recordPlace } from '~/stores/map-messages';
import HexRecordDetails from './HexRecordDetails.vue';
import HexRecordRow from './HexRecordRow.vue';
import HexRecordsSpeciesFilter from './HexRecordsSpeciesFilter.vue';
import { revealInList, startListTransition } from './recordListScroll';
import { useOpenRecord } from './useOpenRecord';
import { useRecordNames, type ApplyNames } from './useRecordNames';

const PAGE_SIZE = 20;
/** Skeleton rows while a new order loads: about the list's height. */
const RESORT_SKELETON_ROWS = 8;
const ROW_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

/** What the records can be sorted by. */
export type RecordSortField = 'date' | 'name';

const props = defineProps<{
  species: readonly SpeciesRow[];
  filter?: OccurrenceFilter | null;
  /** One class (group) to list, or null for all. */
  classKey?: number | null;
  fill?: boolean;
  /** The species box's placeholder. */
  searchPlaceholder?: string;
  /**
   * The results panel's look: the species box as a band across the panel, no "20 of 3.9K records" line or
   * column headings (the sort is the band's `search-actions`), no edge fade, and rounded rows with no rules
   * between them (HexRecordRow's `palette`).
   */
  palette?: boolean;
}>();
/** The open record, as it opens, closes or loads. */
const emit = defineEmits<{ 'open-record': [occurrence: Occurrence | null] }>();
/** Chosen speciesKey, or '' for all species. */
const speciesKey = defineModel<number | ''>('speciesKey', { default: '' });
// shortcut: GBIF's search can't sort by name, so name sorts only the pages loaded so far (by date, newest first);
// revisit if people page far with it on.
const sort = defineModel<ListSort<RecordSortField>>('sort', { default: () => ({ field: 'date', isDescending: true }) });
/** The order the search pages by: the date sort's, else newest first for a name sort to work on. */
const dateOrder = computed<DateOrder>(() => (sort.value.field === 'date' && !sort.value.isDescending ? 'ASC' : 'DESC'));
/** Toggles the date direction, from the column heading. */
const reverseDate = () => (sort.value = { field: 'date', isDescending: dateOrder.value === 'ASC' });

const resultsFilter = useStore($resultsFilter);
const manifest = useStore($speciesManifest);
const { loading, error, run } = useLatestLoad();
const names = useRecordNames(() => props.species, applyNames);
const uniqueId = useId();
/** The listed area: the `filter` prop, else the results panel's (the selected cell, or all results). */
const area = computed(() => props.filter ?? resultsFilter.value);

const records = shallowRef<Occurrence[]>([]);
/** How many of the listed records came from the search: a record opened from the URL can sit first as well. */
const searchedCount = ref(0);
const total = ref<number | null>(null);
/** The records in the order shown. */
const listedRecords = computed(() =>
  sort.value.field === 'name' ? sortedByName(records.value, names.recordName, sort.value.isDescending) : records.value,
);
// GraphQL pages no deeper than MAX_DATED_RECORDS, however many match.
const hasMore = computed(() => total.value !== null && searchedCount.value < Math.min(total.value, MAX_DATED_RECORDS));
/** True while the list reloads in the other order: the rows wait, the header and count stay. */
const isResorting = ref(false);
/** Expanded row's occurrence key, kept in the URL. */
const { expanded, withOpenRecord } = useOpenRecord();
const scroller = ref<HTMLElement>();
const { fadeBottom, update: updateFade } = useScrollFade(scroller);

const detailsId = (key: number) => `${uniqueId}-rec-${key}`;
const aboutHref = (occurrence: Occurrence) => {
  const key = aboutKey(occurrence);
  return key ? speciesPath(key, manifest.value) : undefined;
};

/** What a load fetches: a fresh first page, the first page in the other order (the rows stay until it's back), or the next page. */
type LoadKind = 'first' | 'resort' | 'more';

/** Loads a page of records (see LoadKind). */
async function load(kind: LoadKind = 'first') {
  const baseFilter = area.value;
  const more = kind === 'more';
  isResorting.value = kind === 'resort';
  if (kind === 'first') records.value = [];
  if (!baseFilter) return;
  await run(async (signal) => {
    const pageFilter = {
      ...baseFilter,
      ...(typeof props.classKey === 'number' && { classKey: props.classKey }),
      ...(speciesKey.value !== '' && { speciesKeys: [speciesKey.value] }),
    };
    const page = { order: dateOrder.value, limit: PAGE_SIZE, offset: more ? searchedCount.value : 0 };
    const response = await searchOccurrencesByDate(pageFilter, page, signal);
    if (signal.aborted) return;
    const nextRecords = more ? withNextPage(response.results) : await withOpenRecord(response.results, signal);
    if (signal.aborted) return;
    records.value = nextRecords;
    searchedCount.value = (more ? searchedCount.value : 0) + response.results.length;
    isResorting.value = false;
    void names.nameRecords(nextRecords, signal);
    total.value = response.count;
  });
}

/** The listed records and the next page after them, less the record opened from the URL, already listed first. */
function withNextPage(page: readonly Occurrence[]): Occurrence[] {
  const listed = new Set(records.value.map((occurrence) => occurrence.key));
  return [...records.value, ...page.filter((occurrence) => !listed.has(occurrence.key))];
}

/** Taxa whose scientific name is moving up into the place of a common name that never came. */
const growingTaxa = shallowRef(new Set<number>());

/** The scientific name's view-transition name while it grows into the name's place. */
function scientificNameStyle(occurrence: Occurrence) {
  const key = aboutKey(occurrence);
  return key !== undefined && growingTaxa.value.has(key)
    ? { viewTransitionName: `rec-sci-${occurrence.key}` }
    : undefined;
}

/** Shows a batch of names; where the scientific name takes a missing name's place, it moves up as a view transition. */
async function applyNames(...[nameless, update]: Parameters<ApplyNames>) {
  // An opening or closing row's transition is running: start no other, or it would cut that one short.
  const canAnimate = nameless.length > 0 && !!document.startViewTransition && animating.value === null;
  if (!canAnimate) return update();
  growingTaxa.value = new Set(nameless);
  await nextTick();
  try {
    await startListTransition(scroller.value, async () => {
      update();
      await nextTick();
    });
  } finally {
    growingTaxa.value = new Set();
  }
}

// Another cell, area, filter or group: the picked species may not be there any more (one picked before the list
// opened is).
watch(
  () => JSON.stringify([area.value, props.classKey]),
  (_area, previousArea) => {
    if (previousArea === undefined || speciesKey.value === '') void load();
    else speciesKey.value = ''; // the watch below reloads
  },
  { immediate: true },
);
watch(speciesKey, () => void load());
watch(dateOrder, () => void load('resort'));
watch(records, () => void nextTick(updateFade));

// Mark the expanded record on the map, when it has coordinates: once it's listed, so one opened from the URL too.
const expandedRecord = computed(() => records.value.find((occurrence) => occurrence.key === expanded.value));
watch(
  () => expandedRecord.value?.key,
  () => {
    const record = expandedRecord.value;
    $recordPlace.set(record ? recordPlace(record) : null);
    emit('open-record', record ?? null);
  },
);
onBeforeUnmount(() => $recordPlace.set(null));

/** Photo URLs that failed to load; they drop out of the row and the lightbox. */
const broken = ref(new Set<string>());
/** Photo URLs that have loaded at some size, so their skeletons can go. */
const loaded = ref(new Set<string>());
const photos = (occurrence: Occurrence) => usableImages(occurrence).filter((photo) => !broken.value.has(photo.url));
const firstPhoto = (occurrence: Occurrence): UsableImage | undefined => photos(occurrence)[0];
const isPhotoLoaded = (occurrence: Occurrence) => loaded.value.has(firstPhoto(occurrence)?.url ?? '');
const markBroken = (photo: UsableImage) => (broken.value = new Set(broken.value).add(photo.url));
const markLoaded = (photo: UsableImage) => (loaded.value = new Set(loaded.value).add(photo.url));

const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
/** Record whose photos the lightbox shows. */
const lightboxRecord = shallowRef<Occurrence | null>(null);
const lightboxPhotos = computed(() => (lightboxRecord.value ? photos(lightboxRecord.value) : []));
const lightboxAbout = computed(() => (lightboxRecord.value ? aboutHref(lightboxRecord.value) : undefined));
const positionOf = (key: number | undefined) => listedRecords.value.findIndex((occurrence) => occurrence.key === key);
/** The next record's first photo, for the lightbox to preload. */
const nextRecordPhoto = computed(() => {
  const next = lightboxRecord.value && listedRecords.value[positionOf(lightboxRecord.value.key) + 1];
  return next ? firstPhoto(next) : undefined;
});

/** Opens the lightbox on a record's photos, once it has them as props. */
async function openPhotos(occurrence: Occurrence) {
  lightboxRecord.value = occurrence;
  await nextTick();
  lightbox.value?.open(0);
}

/** The record `delta` rows from `key`; stepping down past the last loaded record loads the next page first. */
async function recordFrom(key: number | undefined, delta: number) {
  const isPastEnd = delta > 0 && positionOf(key) + delta >= listedRecords.value.length;
  if (isPastEnd && hasMore.value && !loading.value) await load('more');
  const position = positionOf(key);
  return position < 0 ? undefined : listedRecords.value[position + delta];
}

/** Scrolls the list (not the panel) so a record's details are in view. */
const revealDetails = (key: number) => revealInList(scroller.value, document.getElementById(detailsId(key)));

/** Moves the lightbox to the next or previous record in the list, opening that row behind it. */
async function stepRecord(delta: number) {
  const next = await recordFrom(lightboxRecord.value?.key, delta);
  if (!next) return;
  expanded.value = next.key;
  await openPhotos(next);
  revealDetails(next.key);
}

/** Up and down arrows in the list open the previous or next record from the focused row, and focus it. */
async function onListKey(event: KeyboardEvent) {
  const delta = ROW_KEYS[event.key];
  const row = event.target instanceof HTMLElement && event.target.closest<HTMLElement>('[data-record]');
  if (!delta || !row) return;
  event.preventDefault();
  const next = await recordFrom(Number(row.dataset.record), delta);
  if (!next) return;
  expanded.value = next.key;
  await nextTick();
  document.querySelector<HTMLElement>(`[aria-controls="${detailsId(next.key)}"]`)?.focus({ preventScroll: true });
  revealDetails(next.key);
}

/**
 * Set by a click in the list and cleared by any key, so a row focused from the keyboard (arrows) and then
 * clicked loses its ring, as a clicked row would.
 */
const usedPointer = ref(false);

/** Row whose photo and name carry view-transition names while it opens or closes (one row, so others don't animate). */
const animating = ref<number | null>(null);
const transitionName = (occurrence: Occurrence, part: 'photo' | 'name') =>
  animating.value === occurrence.key ? { viewTransitionName: `rec-${part}-${occurrence.key}` } : undefined;

/** Expand or collapse a row; where supported the photo moves into the details and the name slides into its place. */
function toggle(occurrence: Occurrence) {
  const next = expanded.value === occurrence.key ? null : occurrence.key;
  if (!document.startViewTransition) {
    expanded.value = next;
    return;
  }
  animating.value = occurrence.key;
  void nextTick(async () => {
    try {
      await startListTransition(scroller.value, async () => {
        expanded.value = next;
        await nextTick();
        if (next !== null) revealDetails(next);
      });
    } finally {
      if (animating.value === occurrence.key) animating.value = null;
    }
  });
}
</script>
<template>
  <div :class="fill ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-2'" @keydown.capture="usedPointer = false">
    <HexRecordsSpeciesFilter
      v-model="speciesKey"
      :species="species"
      :area="area"
      :names="names"
      :placeholder="searchPlaceholder"
      :strip="palette"
    >
      <template v-if="$slots['search-actions']" #actions><slot name="search-actions" /></template>
    </HexRecordsSpeciesFilter>

    <InlineAlert v-if="error" :kind="error" @retry="load()">
      {{
        error === 'unavailable'
          ? 'GBIF is busy right now, so records could not be loaded.'
          : 'Records could not be loaded.'
      }}
    </InlineAlert>

    <ListSkeleton v-else-if="loading && !records.length" label="Loading records" :fill="fill">
      <span class="flex w-[3.25rem] shrink-0 justify-center">
        <SkeletonBlock width="2rem" height="1rem" rounded="sm" />
      </span>
      <span class="flex w-[5.4rem] shrink-0 justify-end"><SkeletonBlock width="4rem" height="0.75rem" /></span>
    </ListSkeleton>
    <p v-else-if="!records.length" class="text-sm text-muted">No records to show.</p>
    <p v-else-if="total !== null && !palette" class="text-xs text-subtle" aria-live="polite">
      {{ compact(records.length) }} of {{ compact(total) }} record{{ total === 1 ? '' : 's' }}
    </p>

    <!-- Column headers sit above the scroll box; colgroups and a stable scrollbar gutter keep the columns aligned. -->
    <!-- In the panel the rows start flush under the band; the gap is for the notices that take their place. -->
    <div v-if="records.length" :class="{ 'flex min-h-0 flex-1 flex-col': fill, '-mt-2': palette }">
      <div v-if="!palette" class="head-row -mx-4 text-xs text-subtle">
        <table class="w-full table-fixed text-sm" role="presentation">
          <colgroup>
            <col class="w-14" />
            <col />
            <col class="w-[3.25rem]" />
            <col class="w-[5.4rem]" />
          </colgroup>
          <tbody>
            <tr>
              <td colspan="2" class="py-1.5 pl-4" aria-hidden="true">Species</td>
              <td class="py-1.5 text-center" aria-hidden="true">Type</td>
              <td class="py-1.5 pr-4 text-right">
                <button
                  type="button"
                  class="sort"
                  :aria-label="dateOrder === 'DESC' ? 'Date, newest first' : 'Date, oldest first'"
                  @click="reverseDate"
                >
                  Date<UiIcon :name="dateOrder === 'DESC' ? 'sort-desc' : 'sort-asc'" class="ml-0.5" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        ref="scroller"
        class="fade-list -mx-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
        :class="[
          fill ? 'min-h-48 flex-1' : 'max-h-[min(23rem,65dvh)]',
          { 'list-inset px-(--list-inset) pt-(--list-inset) pb-3': palette },
          { 'fade-bottom': fadeBottom && !palette, 'clips-transition': animating !== null },
        ]"
        @scroll.passive="updateFade"
      >
        <table
          v-if="!isResorting"
          class="w-full table-fixed text-sm"
          :class="{ 'border-separate border-spacing-0': palette }"
          aria-label="Records"
        >
          <colgroup v-if="palette">
            <col class="w-13" />
            <col />
            <col class="w-12" />
            <col class="w-[4.5rem]" />
          </colgroup>
          <colgroup v-else>
            <col class="w-14" />
            <col />
            <col class="w-[3.25rem]" />
            <col class="w-[5.4rem]" />
          </colgroup>
          <thead class="sr-only">
            <tr>
              <th scope="col">Photo</th>
              <th scope="col">Species</th>
              <th scope="col">Type</th>
              <th
                scope="col"
                :aria-sort="sort.field === 'name' ? undefined : dateOrder === 'DESC' ? 'descending' : 'ascending'"
              >
                Date
              </th>
            </tr>
          </thead>
          <tbody :class="{ 'used-pointer': usedPointer }" @keydown="onListKey" @pointerdown="usedPointer = true">
            <template v-for="occurrence in listedRecords" :key="occurrence.key">
              <HexRecordRow
                :occurrence="occurrence"
                :is-expanded="expanded === occurrence.key"
                :details-id="detailsId(occurrence.key)"
                :photo="firstPhoto(occurrence)"
                :is-photo-loaded="isPhotoLoaded(occurrence)"
                :common-name="names.recordCommonName(occurrence)"
                :name="names.recordName(occurrence)"
                :is-name-pending="names.isNamePending(occurrence)"
                :scientific-name-style="scientificNameStyle(occurrence)"
                :photo-style="transitionName(occurrence, 'photo')"
                :name-style="transitionName(occurrence, 'name')"
                :palette="palette"
                @toggle="toggle(occurrence)"
                @photo-loaded="markLoaded"
                @photo-broken="markBroken"
              />
              <tr
                v-if="expanded === occurrence.key"
                :id="detailsId(occurrence.key)"
                :data-record="occurrence.key"
                :class="{ 'border-b border-border': !palette }"
              >
                <td colspan="4" :class="palette ? 'open-details px-2.5 pt-0.5 pb-2.5' : 'bg-surface-2 px-4 py-3'">
                  <HexRecordDetails
                    :occurrence="occurrence"
                    :photos="photos(occurrence)"
                    :is-photo-loaded="isPhotoLoaded(occurrence)"
                    :name="names.recordName(occurrence)"
                    :about-href="aboutHref(occurrence)"
                    :photo-style="transitionName(occurrence, 'photo')"
                    @photo-loaded="markLoaded"
                    @photo-broken="markBroken"
                    @enlarge="openPhotos(occurrence)"
                  />
                </td>
              </tr>
            </template>
          </tbody>
        </table>

        <ListSkeleton
          v-if="loading"
          :label="isResorting ? 'Loading records' : 'Loading more records'"
          :rows="isResorting ? RESORT_SKELETON_ROWS : 3"
        >
          <span class="flex w-[3.25rem] shrink-0 justify-center">
            <SkeletonBlock width="2rem" height="1rem" rounded="sm" />
          </span>
          <span class="flex w-[5.4rem] shrink-0 justify-end"><SkeletonBlock width="4rem" height="0.75rem" /></span>
        </ListSkeleton>
        <button
          v-else-if="total !== null && hasMore"
          type="button"
          class="mt-2 rounded-md border border-border text-sm"
          :class="
            palette
              ? 'mx-2.5 w-[calc(100%-1.25rem)] py-2 text-muted hover:border-accent hover:text-text'
              : 'mx-4 w-[calc(100%-2rem)] py-1 hover:bg-surface-2'
          "
          @click="load('more')"
        >
          Show more ({{ compact(records.length) }} of {{ compact(total) }})
        </button>
      </div>
    </div>
    <PhotoLightbox
      ref="lightbox"
      :images="lightboxPhotos"
      :name="lightboxRecord ? names.recordName(lightboxRecord) : ''"
      :href="lightboxAbout"
      :next-row-image="nextRecordPhoto"
      :loading="loading"
      @step-row="stepRecord"
    />
  </div>
</template>

<style scoped>
/* The palette list's side padding, which an open record's background reaches over to the panel's edges. */
.list-inset {
  --list-inset: 0.375rem;
}
/* Like a row, a 2px transparent bottom border parts it from the next; the shadows rise 2px to stay out of it. */
.open-details {
  border-bottom: 2px solid transparent;
  background: var(--surface-2) padding-box;
  box-shadow:
    calc(-1 * var(--list-inset)) -2px 0 var(--surface-2),
    var(--list-inset) -2px 0 var(--surface-2);
}
/* A row clicked after arrowing through the list loses its focus ring, as any clicked row would. */
.used-pointer :deep(button:focus-visible) {
  outline: none;
}
/* While a row opens or closes, only the list and that row's photo and name animate, and the overlay is clipped to the
   list (startListTransition). The page stays out, live underneath, or the clip would hide it. Global: these hang
   off <html>, which a scoped selector would never match. */
.clips-transition {
  view-transition-name: rec-list;
}
:global(html.records-transition) {
  view-transition-name: none;
}
:global(html.records-transition::view-transition) {
  clip-path: var(--records-clip);
}
.sort {
  color: inherit;
}
.sort:hover {
  color: var(--text);
}
.head-row {
  overflow-y: hidden;
  scrollbar-gutter: stable;
  box-shadow: inset 0 -1px 0 var(--border-strong);
}
</style>
