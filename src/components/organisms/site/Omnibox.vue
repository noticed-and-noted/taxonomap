<script setup lang="ts">
/**
 * Header search (client:idle). What a species or group pick does depends on
 * the page (`mode`): on the map it adds it to the What filter's taxa (records
 * of any are shown); on the tree it moves the tree there (the filter is left
 * alone); on other pages it opens that result's About page. Species: see
 * useNameSearch. Places: once you switch to them, typing stays on places,
 * searched as you type (usePlaceSearch), until you switch back to species.
 * The first result is highlighted until you arrow, so Enter picks it. The
 * highlighted species result is previewed beside the list, with a link to its
 * About page; Cmd/Ctrl-Enter opens that page, and Cmd/Ctrl-Shift-Enter
 * searches places (or, from places, goes back to species and groups). In Dots, groups, places and species are listed
 * together, each under what picking it does. ARIA 1.2 combobox with a listbox popup.
 */
import { useStore } from '@nanostores/vue';
import { navigate } from 'astro:transitions/client';
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { useKeyboardFit } from '~/composables/useKeyboardFit';
import { useNameSearch } from '~/composables/useNameSearch';
import { usePlaceSearch } from '~/composables/usePlaceSearch';
import { loadNameIndex } from '~/lib/data/name-index';
import { pluralise } from '~/lib/format';
import { sortByRank, type NameHit } from '~/lib/gbif';
import type { Place } from '~/lib/geocode';
import { aboutPath } from '~/lib/species/links';
import { $openAboutKey, openAbout as openAboutPanel } from '~/stores/about';
import { $taxonKeys, clearHexSelection, viewParam } from '~/stores/explorer';
import { $occurrenceFilter } from '~/stores/filters';
import { $flyTo } from '~/stores/map-messages';
import { flyToRecords, shouldFitTaxa } from '~/stores/fly-to-taxa';
import { $mode, setMapMode } from '~/stores/mode';
import { exitNearMode } from '~/stores/near';
import { replaceTaxa, taxonFromHit, type TaxonGroup } from '~/stores/taxon';
import { $treeFocus } from '~/stores/tree';
import { hrefWith } from '~/stores/url-sync';
import OmniboxHintBar from './OmniboxHintBar.vue';
import { DOT_HEADINGS, dotOptions, type OmniboxOption as Option } from './omniboxOptions';
import OmniboxPlaceholderRow from './OmniboxPlaceholderRow.vue';
import OmniboxResult from './OmniboxResult.vue';
import TaxonPreview from './TaxonPreview.vue';

/** What picking a species or group does: add it to the map, move the tree there, or open its About page. */
export type SearchMode = 'map' | 'tree' | 'about';
const props = defineProps<{ mode: SearchMode }>();

const mapMode = useStore($mode);
/** On the map in Dots, the box finds groups and places at once, and species open in Explore. */
const isDots = computed(() => props.mode === 'map' && mapMode.value === 'dots');

/** Species and group results shown at once. */
const MAX_RESULTS = 20;
/** Rows the list fills to with placeholders while results load. */
const MIN_ROWS = 3;
/** Typed characters before the switch to places (or species) is offered. */
const MIN_SWITCH_QUERY = 2;
/** The dropdown's least height when an on-screen keyboard squeezes it. */
const MIN_DROPDOWN_HEIGHT = 160;
/** Room kept between the dropdown's foot and the visible area's. */
const DROPDOWN_MARGIN = 8;
// The omnibox hydrates on idle, and hydrating v-model empties the input, so
// read anything typed before then from the server-rendered box first.
const query = ref(
  import.meta.env.SSR ? '' : ((document.getElementById('omnibox-input') as HTMLInputElement | null)?.value ?? ''),
);
const open = ref(false);
/** Highlighted row; the first result by default, so Enter picks it. */
const active = ref(0);
const {
  hits: taxa,
  loading: liveLoading,
  failed: liveFailed,
  search,
  settle,
  answered: answeredText,
  reset: resetSearch,
} = useNameSearch({
  max: MAX_RESULTS,
  order: sortByRank,
});
/** Showing place results rather than species and groups; typing keeps it. */
const inPlaces = ref(false);
const {
  places,
  loading: placeLoading,
  slow: placeSlow,
  failed: placeFailed,
  answered: placesAnswered,
  search: searchPlaces,
  flush: flushPlaces,
  reset: resetPlaces,
} = usePlaceSearch();
const searchBox = useTemplateRef('searchBox');
const input = computed(() => searchBox.value?.input);

/** Short note shown under the box when a pick could not be applied (the What list is full). */

/** What is loading, if anything: shown in the place row's spot. */
const searching = computed(() =>
  placeLoading.value ? 'places' : liveLoading.value && !inPlaces.value ? 'species' : null,
);

/** The species search has answered what's typed and found nothing; a busy GBIF has its own note. */
const hasNoSpecies = computed(
  () =>
    !inPlaces.value &&
    !searching.value &&
    !liveFailed.value &&
    !options.value.some((option) => !isSwitchOption(option)) &&
    !!query.value.trim() &&
    answeredText.value === query.value,
);

/** Placeholder rows to show while results load: enough to make three rows with what's in. */
const placeholderRows = computed(() => (searching.value ? Math.max(0, MIN_ROWS - listOptions.value.length) : 0));

const options = computed<Option[]>(() => {
  if (isDots.value) return dotOptions(query.value, places.value, taxa.value);
  const rows: Option[] = inPlaces.value
    ? places.value.map((place, index) => ({ kind: 'place', id: `omni-place-${index}`, place }))
    : taxa.value.map((hit) => ({ kind: 'taxon', id: `omni-taxon-${hit.key}`, hit }));
  // The switch waits for results so it doesn't jump down the list as they land; Cmd/Ctrl-Shift-Enter switches meanwhile.
  if (query.value.trim().length >= MIN_SWITCH_QUERY && !searching.value) {
    rows.push(
      inPlaces.value
        ? { kind: 'species-search', id: 'omni-species-search' }
        : { kind: 'place-search', id: 'omni-place-search' },
    );
  }
  return rows;
});

const isSwitchOption = (option: Option) => option.kind === 'place-search' || option.kind === 'species-search';

/** The switch to places (or back to species) is always last, so the scrolling rows keep their indexes into `options`. */
const listOptions = computed(() => options.value.filter((option) => !isSwitchOption(option)));

/** Whether the scrolling list has anything in it; an empty one would leave stray padding above the place row. */
const hasRows = computed(() => listOptions.value.length > 0 || placeholderRows.value > 0);

const switchOption = computed(() => options.value.find(isSwitchOption));

const activeId = computed(() => options.value[active.value]?.id);

// Arrowing past the list's edge would otherwise highlight a row nobody can see; hovered and tapped rows are already in view, so "nearest" leaves them be.
watch(activeId, (id) => {
  if (id) void nextTick(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' }));
});

/** The result to preview: the highlighted species/group (the first, if the highlight's row has gone). */
const previewHit = computed<NameHit | null>(() => {
  if (inPlaces.value) return null;
  const option = options.value[active.value] ?? options.value[0];
  return option?.kind === 'taxon' ? option.hit : null;
});

/** Every rank has an About, in the map's side panel. */
const aboutHref = (hit: NameHit) => aboutPath(hit.key);

/** What Enter does right now, for the hint bar. */
const enterLabel = computed(() => {
  const option = options.value[active.value];
  if (option?.kind === 'taxon') return selectLabel() ?? 'About';
  if (option?.kind === 'place') return 'Go to place';
  if (option?.kind === 'group') return 'Show its dots';
  if (option?.kind === 'species-search') return 'Search species';
  return 'Search places';
});
/** Whether the highlighted row is the switch itself, whose shortcut would then repeat Enter. */
const isSwitchHighlighted = computed(() => {
  const option = options.value[active.value];
  return !option || isSwitchOption(option);
});

/** Empty the box and put the list away once a result is picked. */
function finishPick() {
  query.value = '';
  inPlaces.value = false;
  resetPlaces();
  resetSearch();
  close();
  input.value?.blur();
}

/** Opens a result's About: in place on the map, going to the map first from other pages. */
function openAbout(hit: NameHit) {
  const href = aboutHref(hit);
  finishPick();
  if (props.mode === 'map') openAboutPanel(hit.key);
  else void navigate(href);
}

/** Typing searches species, or places once switched to them. */
function onInput() {
  open.value = true;
  active.value = 0;
  if (inPlaces.value || isDots.value) searchPlaces(query.value);
  if (!inPlaces.value) search(query.value);
}

/** Warms the data a search needs, and reopens the list over what's typed. */
function onFocus() {
  void loadNameIndex(); // warm the index on first focus
  if (query.value) reopen();
}

/**
 * Puts the list away, keeping what's typed. The highlight resets when the list next opens, not here: on iOS a
 * tap on the preview's About link blurs the box first, and resetting would re-point the link at the first result.
 */
function close() {
  open.value = false;
}

/** Shows the list again from its first row. */
function reopen() {
  open.value = true;
  active.value = 0;
}

/** Switch to places for what's typed, searching now rather than after the debounce. */
function showPlaces() {
  if (!query.value.trim()) return;
  inPlaces.value = true;
  open.value = true;
  active.value = 0;
  searchPlaces(query.value);
  flushPlaces();
}

/** Switch back to species and groups for what's typed. */
function showSpecies() {
  inPlaces.value = false;
  resetPlaces();
  open.value = true;
  active.value = 0;
  search(query.value);
}

/** Picking a result in place, per page; none where a pick opens its About page. */
const SELECT_ACTIONS: Partial<Record<SearchMode, { label: string; caption: string; icon: 'globe' | 'tree' }>> = {
  map: { label: 'Filter on map', caption: 'Filter', icon: 'globe' },
  tree: { label: 'Show in tree', caption: 'Tree', icon: 'tree' },
};

const selectAction = computed(() =>
  isDots.value ? { label: 'Open in Explore', caption: 'Explore', icon: 'globe' as const } : SELECT_ACTIONS[props.mode],
);

/** Label for picking a result in place; undefined where a pick opens its About page. */
function selectLabel(): string | undefined {
  return selectAction.value?.label;
}

/** Shows only a group's dots. */
function pickGroup(group: TaxonGroup) {
  finishPick();
  clearHexSelection();
  $taxonKeys.set(group.taxa.map(({ key }) => key));
}

/** Whether a row is the first of its kind in Dots, and so has the kind's heading over it. */
const headingOver = (option: Option, index: number) =>
  isDots.value && listOptions.value[index - 1]?.kind !== option.kind ? DOT_HEADINGS[option.kind] : undefined;

/** Applies a species or group pick as the page's mode says (see SearchMode). */
async function pickTaxon(hit: NameHit) {
  if (props.mode === 'about') {
    openAbout(hit);
    return;
  }
  finishPick();
  // The tree browses on its own; only "View on map" there touches the filter.
  if (props.mode === 'tree') {
    $treeFocus.set(hit.key);
    return;
  }
  // With About open, the pick is the next thing to read about.
  if ($openAboutKey.get() !== null) {
    openAboutPanel(hit.key);
    return;
  }
  // The dots can't be of one species.
  if (isDots.value) setMapMode('explore');
  replaceTaxa(taxonFromHit(hit));
  // Just the picked taxon's records, under the other filters.
  if (shouldFitTaxa()) void flyToRecords({ ...$occurrenceFilter.get(), taxonKeys: [hit.key] });
}

/** Shows a place on the map, going to the map first from other pages. */
function pickPlace(place: Place) {
  finishPick();
  if (props.mode !== 'map') {
    // The map comes back as it was left, and a Near me panel left open would hold it on its own spot.
    exitNearMode();
    void navigate(hrefWith('/', { view: viewParam({ lng: place.lng, lat: place.lat, zoom: place.bbox ? 8 : 10 }) }));
    return;
  }
  $flyTo.set(
    place.bbox
      ? { kind: 'bounds', bbox: place.bbox, maxZoom: 12 }
      : { kind: 'point', lng: place.lng, lat: place.lat, zoom: 10 },
  );
}

/** Acts on a row: pick a result, or switch between species and places. */
function choose(option: Option | undefined) {
  if (!option) return;
  if (option.kind === 'taxon') void pickTaxon(option.hit);
  else if (option.kind === 'group') pickGroup(option.group);
  else if (option.kind === 'place') pickPlace(option.place);
  else if (option.kind === 'place-search') showPlaces();
  else showSpecies();
}

/** Set on pointerdown: Safari's click events don't say whether a finger or a mouse made them. */
let lastPointerType = '';

/** Phones have no hover, so a tap on another species row previews it first; tapping it again (or the preview's buttons) picks it. */
function onRowClick(option: Option, index: number) {
  if (lastPointerType === 'touch' && option.kind === 'taxon' && index !== active.value) active.value = index;
  else choose(option);
}

/** Enter picks the highlighted row; with Cmd/Ctrl it opens the About page, and with Shift too it switches search. */
async function onEnter(event: KeyboardEvent) {
  event.preventDefault();
  const isModified = event.metaKey || event.ctrlKey;
  if (isModified && event.shiftKey && !isDots.value) {
    if (inPlaces.value) showSpecies();
    else showPlaces();
    return;
  }
  const typed = query.value;
  // The list may still hold the previous text's results, so answer what's typed before picking.
  if (!inPlaces.value) await settle();
  if (query.value !== typed) return;
  const option = options.value[active.value];
  if (isModified && previewHit.value) openAbout(previewHit.value);
  else if (option) choose(option);
  // Nothing to pick yet (still loading, or no matches): look for a place now.
  else if (inPlaces.value || isDots.value) flushPlaces();
  else showPlaces();
}

/** Moves the highlight by `delta` rows, wrapping at either end. */
function stepActive(delta: number) {
  const count = options.value.length;
  active.value = count ? (active.value + delta + count) % count : 0;
}

/** Combobox keys: arrows move, Enter picks, Escape closes the list and then clears the box. */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!open.value) reopen();
    stepActive(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    stepActive(-1);
  } else if (event.key === 'Enter') {
    void onEnter(event);
  } else if (event.key === 'Escape') {
    if (open.value) close();
    else query.value = '';
  }
}

/** Closes the list when focus leaves the search and its dropdown. */
function onBlur(event: FocusEvent) {
  const next = event.relatedTarget as Node | null;
  if (!next || !(event.currentTarget as HTMLElement).parentElement?.contains(next)) close();
}

const dropdown = ref<HTMLDivElement>();
const isShown = computed(
  () =>
    open.value &&
    (options.value.length > 0 || !!searching.value || (inPlaces.value && (placeFailed.value || placesAnswered.value))),
);
/** Keeps the dropdown above an on-screen keyboard. */
const fitHeight = useKeyboardFit(dropdown, isShown, { minHeight: MIN_DROPDOWN_HEIGHT, margin: DROPDOWN_MARGIN });

// Search for anything typed before hydration (see query).
onMounted(() => {
  if (!query.value) return;
  if (document.activeElement === input.value) onFocus();
  onInput();
});
</script>

<template>
  <div class="omnibox relative w-full max-w-xl" data-tour="search" @focusout="onBlur">
    <label for="omnibox-input" class="sr-only">Search species or places</label>
    <div
      class="flex items-center gap-2 rounded-[var(--radius)] border border-border bg-surface px-3 shadow-panel transition-colors duration-200 has-[input:focus]:border-accent has-[input:focus]:outline has-[input:focus]:outline-2 has-[input:focus]:outline-[var(--focus)]"
    >
      <slot name="leading" />
      <svg
        viewBox="0 0 24 24"
        class="size-4 shrink-0 text-text"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <!-- A span, not the placeholder attribute: Chrome drops the placeholder's ellipsis while the input has focus. -->
      <div class="relative min-w-0 flex-1">
        <span
          v-if="!query"
          class="pointer-events-none absolute inset-0 truncate text-sm leading-[calc(var(--header-height)-2px)] text-subtle"
          aria-hidden="true"
          >Search species or places…</span
        >
        <SearchInput
          id="omnibox-input"
          ref="searchBox"
          v-model="query"
          icon="none"
          bare
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          class="h-[calc(var(--header-height)-2px)] text-ellipsis text-text focus:outline-none"
          aria-autocomplete="list"
          aria-controls="omnibox-listbox"
          :aria-expanded="open && options.length > 0"
          :aria-activedescendant="activeId"
          @input="onInput"
          @focus="onFocus"
          @keydown="onKeydown"
        />
      </div>
    </div>

    <!-- One floating panel 6 px under the bar, as the filter summary sits: the results, and beside them the preview. -->
    <div
      v-show="isShown"
      ref="dropdown"
      class="dropdown absolute left-0 right-0 top-full z-40 mt-1.5 flex"
      :class="{ 'with-preview': previewHit }"
      :style="fitHeight ? { maxHeight: `${fitHeight}px` } : undefined"
    >
      <div class="results-panel flex min-h-0 min-w-0 flex-1 flex-col">
        <!-- The switch back to species waits for results, so a stuck search needs its own way out. -->
        <div
          v-if="inPlaces && placeSlow"
          class="flex min-h-9 shrink-0 items-center gap-3 border-b border-border bg-surface-2 py-1.5 pl-5 pr-4 text-sm"
        >
          <UiIcon name="info" size="1rem" class="shrink-0 text-subtle" />
          <span class="min-w-0 flex-1 text-muted">Place search is taking a long time</span>
          <button
            type="button"
            class="shrink-0 text-text underline underline-offset-2"
            @mousedown.prevent
            @click="showSpecies"
          >
            Back to species
          </button>
        </div>
        <!-- The switch to places (or species) sits below the scrolling rows, so it never moves as they scroll. -->
        <div
          id="omnibox-listbox"
          role="listbox"
          :aria-label="inPlaces ? 'Places' : 'Species and places'"
          class="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <ul v-if="hasRows" role="presentation" class="max-h-[60vh] min-h-0 overflow-auto overscroll-contain py-1">
            <!-- Hover highlights for mice only: iOS treats a tap whose mousemove changes the page as a hover, and holds back the click. -->
            <template v-for="(option, index) in listOptions" :key="option.id">
              <li
                v-if="headingOver(option, index)"
                role="presentation"
                class="flex items-baseline justify-between gap-3 pb-1 pl-5 pr-4 pt-2.5 text-xs text-subtle"
              >
                <span class="font-medium">{{ headingOver(option, index)!.title }}</span>
                <span>{{ headingOver(option, index)!.detail }}</span>
              </li>
              <li
                :id="option.id"
                role="option"
                :aria-selected="index === active"
                class="flex min-h-9 cursor-pointer items-center gap-3 py-1.5 pl-5 pr-4 text-sm aria-selected:bg-surface-2"
                @mousedown.prevent
                @pointerdown="lastPointerType = $event.pointerType"
                @click="onRowClick(option, index)"
                @pointermove="$event.pointerType === 'mouse' && (active = index)"
              >
                <OmniboxResult :option="option" />
              </li>
            </template>
            <!-- Placeholder rows where results will land, so nothing jumps when they arrive. -->
            <OmniboxPlaceholderRow v-for="row in placeholderRows" :key="`skel-${row}`" :row="row" />
          </ul>
          <div
            v-if="switchOption"
            :id="switchOption.id"
            role="option"
            :aria-selected="active === options.length - 1"
            :class="{ 'border-t': hasRows }"
            class="mt-auto flex min-h-11 shrink-0 cursor-pointer items-center gap-3 border-border px-5 text-sm aria-selected:bg-surface-2"
            @mousedown.prevent
            @click="choose(switchOption)"
            @pointermove="$event.pointerType === 'mouse' && (active = options.length - 1)"
          >
            <UiIcon
              :name="switchOption.kind === 'place-search' ? 'map-pin' : 'search'"
              size="1rem"
              class="text-subtle"
            />
            <span class="min-w-0 truncate text-muted"
              >Search {{ switchOption.kind === 'place-search' ? 'places' : 'species' }} for “{{ query.trim() }}”</span
            >
          </div>
          <span v-if="searching" role="none" class="sr-only">Searching {{ searching }}…</span>
        </div>
        <p
          v-if="inPlaces && placesAnswered && !places.length && !placeFailed && !placeLoading"
          class="px-5 py-2.5 text-sm text-muted"
        >
          No places found.
        </p>
        <p v-if="hasNoSpecies" class="px-5 py-2.5 text-sm text-muted">
          {{ isDots ? 'Nothing found.' : 'No species or groups found.' }}
        </p>
        <p v-if="inPlaces && placeFailed" class="px-5 py-2.5 text-sm text-muted">
          Place search is unavailable right now.
        </p>
        <p v-if="liveFailed && !inPlaces" class="border-t border-border px-5 py-1.5 text-xs text-subtle">
          Live species search is busy; showing saved names only.
        </p>
        <OmniboxHintBar
          v-if="options.length"
          :enter-label="enterLabel"
          :can-open-about="!!previewHit && !!selectLabel()"
          :switch-label="isSwitchHighlighted || isDots ? undefined : inPlaces ? 'Species' : 'Places'"
        />
      </div>
      <TaxonPreview
        v-if="previewHit"
        class="preview-panel"
        :hit="previewHit"
        :href="aboutHref(previewHit)"
        :about-label="'About'"
        :select="selectAction"
        @select="pickTaxon(previewHit)"
        @about="close"
      />
    </div>
    <p class="sr-only" aria-live="polite">
      {{ open ? `${taxa.length} species ${pluralise(taxa.length, 'result')}` : '' }}
    </p>
  </div>
</template>

<style scoped>
/* Phones: the box is narrow between the header pills, so the dropdown anchors
   to the (positioned) header instead and spans its full width. */
@media (max-width: 639.98px) {
  .omnibox {
    position: static;
    max-width: none;
  }
}

/* A popover: the house surface on a strong hairline, with the shadow. Phones: the preview stacks under the results.
   From 640 px it stands beside them, as tall, behind a hairline. */
.dropdown {
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.preview-panel {
  border-top: 1px solid var(--border);
}

@media (min-width: 640px) {
  .dropdown {
    flex-direction: row;
    align-items: stretch;
  }

  .preview-panel {
    flex: none;
    width: 13rem;
    border-top: 0;
    border-left: 1px solid var(--border);
  }
}

/* Wide screens: the preview hangs past the bar's right edge (over the header's buttons), so the results keep the
   bar's full width. */
@media (min-width: 1024px) {
  .dropdown.with-preview {
    right: auto;
    width: calc(100% + 13.5rem);
  }

  .preview-panel {
    width: 13.5rem;
  }
}
</style>
