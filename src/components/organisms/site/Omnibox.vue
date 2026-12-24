<script setup lang="ts">
/**
 * Header search (client:idle). What a species or group pick does depends on
 * the page (`mode`): on the map it opens in the mode you are in (Explore's What filter, or what
 * Analyse shows); on the tree it moves the tree there (the filter is left
 * alone); on other pages it opens that result's About page. The preview's
 * "Open in" choices send it anywhere else (useTaxonOpenings). Species: see
 * useNameSearch. Places: once you switch to them, typing stays on places,
 * searched as you type (usePlaceSearch), until you switch back to species.
 * The first result is highlighted until you arrow, so Enter picks it. The
 * highlighted species result is previewed beside the list, with a link to its
 * About page; Cmd/Ctrl-Enter opens that page, and Cmd/Ctrl-Shift-Enter
 * searches places (or, from places, goes back to species and groups). Opened with nothing typed, it lists the map's
 * modes, the Tree of Life and the recent searches instead (useOmniboxGoTo); Cmd/Ctrl-K opens it. ARIA 1.2 combobox with a listbox popup.
 */
import { navigate } from 'astro:transitions/client';
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { useKeyboardFit } from '~/composables/useKeyboardFit';
import { useNameSearch } from '~/composables/useNameSearch';
import { useOmniboxGoTo } from '~/composables/useOmniboxGoTo';
import { usePlaceSearch } from '~/composables/usePlaceSearch';
import { useSearchShortcut } from '~/composables/useSearchShortcut';
import { useTaxonOpenings } from '~/composables/useTaxonOpenings';
import { loadNameIndex } from '~/lib/data/name-index';
import { TREE_PATH, type DestinationId } from '~/lib/destinations';
import { pluralise } from '~/lib/format';
import { sortByRank, type NameHit } from '~/lib/gbif';
import type { Place } from '~/lib/geocode';
import type { OpeningId } from '~/lib/openings';
import { richnessGroupOf } from '~/lib/richness/groupOfTaxon';
import { choiceNumber } from '~/lib/shortcut-keys';
import { aboutPath } from '~/lib/species/links';
import { openAbout as openAboutPanel } from '~/stores/about';
import { showMapDestination } from '~/stores/destination';
import { viewParam } from '~/stores/explorer';
import { $flyTo } from '~/stores/map-messages';
import { exitNearMode } from '~/stores/near';
import { showTaxonOnMap } from '~/stores/open-taxon';
import { loadRecentSearches, rememberPlace, rememberTaxon } from '~/stores/recent-searches';
import { $treeFocus } from '~/stores/tree';
import { hrefWith } from '~/stores/url-sync';
import OmniboxHintBar from './OmniboxHintBar.vue';
import type { OmniboxListOption, OmniboxOption as Option, OmniboxSwitch } from './omniboxOptions';
import OmniboxPlaceholderRow from './OmniboxPlaceholderRow.vue';
import OmniboxRow from './OmniboxRow.vue';
import TaxonPreview from './TaxonPreview.vue';

/** What picking a species or group does: add it to the map, move the tree there, or open its About page. */
export type SearchMode = 'map' | 'tree' | 'about';
const props = defineProps<{ mode: SearchMode }>();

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
/** Highlighted row; the first by default (see `firstRow`), so Enter picks it. */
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
    !taxa.value.length &&
    !!query.value.trim() &&
    answeredText.value === query.value,
);

/** Placeholder rows to show while results load: enough to make three rows with what's in. */
const placeholderRows = computed(() => (searching.value ? Math.max(0, MIN_ROWS - results.value.length) : 0));

/** The species and groups, or the places, that match what's typed. */
const results = computed<OmniboxListOption[]>(() =>
  inPlaces.value
    ? places.value.map((place, index) => ({ kind: 'place', id: `omni-place-${index}`, place }))
    : taxa.value.map((hit) => ({ kind: 'taxon', id: `omni-taxon-${hit.key}`, hit })),
);

const { isIdle, groups, firstRow } = useOmniboxGoTo({ query, isOpen: open, inPlaces, results, page: props.mode });

/** The row that switches to places, or back to species. */
const switchOption = computed<OmniboxSwitch | null>(() => {
  // It waits for results so it doesn't jump down the list as they land; Cmd/Ctrl-Shift-Enter switches meanwhile.
  if (query.value.trim().length < MIN_SWITCH_QUERY || searching.value) return null;
  return inPlaces.value
    ? { kind: 'species-search', id: 'omni-species-search' }
    : { kind: 'place-search', id: 'omni-place-search' };
});

/** Every row in order. The switch is always last, so the scrolling rows keep their indexes. */
const options = computed<Option[]>(() => [
  ...groups.value.flatMap((group) => group.options),
  ...(switchOption.value ? [switchOption.value] : []),
]);

/** Whether the scrolling list has anything in it; an empty one would leave stray padding above the place row. */
const hasRows = computed(() => groups.value.length > 0 || placeholderRows.value > 0);

/** The list's name for screen readers. */
const listLabel = computed(() => {
  if (isIdle.value) return 'Modes, pages and recent searches';
  return inPlaces.value ? 'Places' : 'Species and places';
});

const activeId = computed(() => options.value[active.value]?.id);

// Arrowing past the list's edge would otherwise highlight a row nobody can see; hovered and tapped rows are already in view, so "nearest" leaves them be.
watch(activeId, (id) => {
  if (id) void nextTick(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' }));
});

/** The result or recent search to preview: the highlighted species/group (the first, if the highlight's row has gone). */
const previewHit = computed<NameHit | null>(() => {
  const option = options.value[active.value] ?? options.value[0];
  return option?.kind === 'taxon' ? option.hit : null;
});

const { openings, hasNoRichness, mainOpening } = useTaxonOpenings(previewHit, props.mode);

/** Every rank has an About, in the map's side panel. */
const aboutHref = (hit: NameHit) => aboutPath(hit.key);

/** What Enter does right now, for the hint bar. */
const enterLabel = computed(() => {
  const option = options.value[active.value];
  if (option?.kind === 'destination') return 'Go';
  if (option?.kind === 'taxon') return openings.value[0]!.action;
  if (option?.kind === 'place') return 'Go to place';
  if (option?.kind === 'species-search') return 'Search species';
  return 'Search places';
});
/** Whether the highlighted row is the switch itself, whose shortcut would then repeat Enter. */
const isSwitchHighlighted = computed(() => {
  const option = options.value[active.value];
  return !option || option === switchOption.value;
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

/** Typing searches species, or places once switched to them. */
function onInput() {
  reopen();
  if (inPlaces.value) searchPlaces(query.value);
  else search(query.value);
}

/** Warms the data a search needs, and opens the list: over what's typed, or of where to go. */
function onFocus() {
  void loadNameIndex(); // warm the index on first focus
  reopen();
}

/**
 * Puts the list away, keeping what's typed. The highlight resets when the list next opens, not here: on iOS a
 * tap on the preview's About link blurs the box first, and resetting would re-point the link at the first result.
 */
function close() {
  open.value = false;
}

/** Shows the list from its first row. */
function reopen() {
  if (!open.value) loadRecentSearches();
  open.value = true;
  active.value = firstRow();
}

/** Puts the cursor in the box with its text selected, and opens the list. */
function openSearch() {
  input.value?.focus();
  input.value?.select();
  if (!open.value) reopen();
}

const shortcutHint = useSearchShortcut(openSearch);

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

/** Goes to where a result opens: in place on this page, or by a link to the other. */
function followOpening(hit: NameHit, id: OpeningId, richnessGroup: string | null) {
  const isOnMap = props.mode === 'map';
  if (id === 'about') {
    if (isOnMap) openAboutPanel(hit.key);
    else void navigate(aboutHref(hit));
  } else if (id === 'tree') {
    if (props.mode === 'tree') $treeFocus.set(hit.key);
    else void navigate(`${TREE_PATH}?focus=${hit.key}`);
  } else {
    showTaxonOnMap(hit, { destination: id, richnessGroup, isOnMap });
    // Without its view, the link has the map go to the taxon's records.
    if (!isOnMap) void navigate(hrefWith('/', id === 'explore' ? { view: null } : {}));
  }
}

/** Opens a result somewhere. Explore stands in for Richness when that has no map of it. */
async function openIn(hit: NameHit, id: OpeningId) {
  const typed = query.value;
  const richnessGroup = id === 'richness' ? await richnessGroupOf(hit).catch(() => null) : null;
  if (query.value !== typed) return;
  rememberTaxon(hit);
  finishPick();
  followOpening(hit, id === 'richness' && !richnessGroup ? 'explore' : id, richnessGroup);
}

/** One of the preview's choices was picked; About is a link and goes there itself. */
function onOpeningPicked(hit: NameHit, id: OpeningId) {
  if (id !== 'about') {
    void openIn(hit, id);
    return;
  }
  rememberTaxon(hit);
  close();
}

/** Shows a place on the map, going to the map first from other pages. */
function pickPlace(place: Place) {
  rememberPlace(place);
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

/** Goes to a mode or page. From other pages the map opens as it was left, in the mode picked. */
function goTo(id: DestinationId) {
  finishPick();
  if (id === 'tree') {
    if (props.mode !== 'tree') void navigate(TREE_PATH);
    return;
  }
  showMapDestination(id);
  if (props.mode !== 'map') void navigate(hrefWith('/'));
}

/** Acts on a row: go to a page, pick a result, or switch between species and places. */
function choose(option: Option | undefined) {
  if (!option) return;
  if (option.kind === 'destination') goTo(option.destination.id);
  else if (option.kind === 'taxon') void openIn(option.hit, mainOpening(option.hit));
  else if (option.kind === 'place') pickPlace(option.place);
  else if (option.kind === 'place-search') showPlaces();
  else showSpecies();
}

/** Phones have no hover, so a tap on another species previews it first; tapping it again (or the preview's buttons) picks it. */
function onRowPick(option: Option, index: number, pointerType: string) {
  if (pointerType === 'touch' && option.kind === 'taxon' && index !== active.value) active.value = index;
  else choose(option);
}

/** Picks the highlighted row, or opens the previewed taxon's About page. */
function pickActive(isAboutWanted: boolean) {
  if (isAboutWanted && previewHit.value) void openIn(previewHit.value, 'about');
  else choose(options.value[active.value]);
}

/** Enter picks the highlighted row; with Cmd/Ctrl it opens the About page, and with Shift too it switches search. */
async function onEnter(event: KeyboardEvent) {
  event.preventDefault();
  const isModified = event.metaKey || event.ctrlKey;
  if (isModified && event.shiftKey) {
    if (inPlaces.value) showSpecies();
    else showPlaces();
    return;
  }
  // Modes, pages and recent searches never wait for an answer.
  if (isIdle.value || options.value[active.value]?.kind === 'destination') {
    pickActive(isModified);
    return;
  }
  const typed = query.value;
  // The list may still hold the previous text's results, so answer what's typed before picking.
  if (!inPlaces.value) await settle();
  if (query.value !== typed) return;
  if (options.value[active.value]) pickActive(isModified);
  // Nothing to pick yet (still loading, or no matches): look for a place now.
  else if (inPlaces.value) flushPlaces();
  else showPlaces();
}

/** Opens the preview's numbered choice, for what's typed rather than an earlier text's result, as Enter does. */
async function onChoiceKey(event: KeyboardEvent, number: number) {
  if (!open.value || !previewHit.value) return;
  // Option and a number would otherwise type a symbol.
  event.preventDefault();
  const typed = query.value;
  await settle();
  const opening = openings.value[number - 1];
  if (query.value !== typed || !previewHit.value || !opening) return;
  if (opening.id === 'richness' && hasNoRichness.value) return;
  void openIn(previewHit.value, opening.id);
}

/** Moves the highlight by `delta` rows, wrapping at either end. */
function stepActive(delta: number) {
  const count = options.value.length;
  // From no highlight (a touch screen's idle list), up starts at the last row as down does at the first.
  const from = active.value < 0 && delta < 0 ? 0 : active.value;
  active.value = count ? (from + delta + count) % count : 0;
}

/** Combobox keys: arrows move, Enter picks, Option or Alt and a number opens one of the preview's choices, Escape closes the list and then clears the box. */
function onKeydown(event: KeyboardEvent) {
  const number = choiceNumber(event);
  if (number !== null) {
    void onChoiceKey(event, number);
  } else if (event.key === 'ArrowDown') {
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

// Catch up with a box focused or typed in before hydration (see query).
onMounted(() => {
  if (document.activeElement === input.value) onFocus();
  if (query.value) onInput();
});
</script>

<template>
  <div class="omnibox relative w-full max-w-xl" data-tour="search" @focusout="onBlur">
    <label for="omnibox-input" class="sr-only">Search species, places or pages</label>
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
          ><span class="max-sm:hidden">Search species, places or pages…</span
          ><span class="sm:hidden">Search or go to…</span></span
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
          @click="open || reopen()"
          @keydown="onKeydown"
        />
      </div>
      <KeyHint v-if="shortcutHint && !query" :keys="shortcutHint" class="shortcut-hint shrink-0" aria-hidden="true" />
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
        <div id="omnibox-listbox" role="listbox" :aria-label="listLabel" class="flex min-h-0 min-w-0 flex-1 flex-col">
          <ul v-if="hasRows" role="presentation" class="max-h-[60vh] min-h-0 overflow-auto overscroll-contain py-1">
            <li v-for="group in groups" :key="group.id" role="presentation" :class="{ 'px-1.5': isIdle }">
              <ListSection
                v-if="group.label"
                :id="`omni-group-${group.id}`"
                :title="group.label"
                class="group-label"
                :class="{ 'is-inset': isIdle }"
              />
              <ul
                :role="group.label ? 'group' : 'presentation'"
                :aria-labelledby="group.label && `omni-group-${group.id}`"
              >
                <OmniboxRow
                  v-for="(option, index) in group.options"
                  :id="option.id"
                  :key="option.id"
                  :option="option"
                  :is-active="group.start + index === active"
                  :is-inset="isIdle"
                  @pick="onRowPick(option, group.start + index, $event)"
                  @highlight="active = group.start + index"
                />
              </ul>
            </li>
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
        <p v-if="hasNoSpecies" class="px-5 py-2.5 text-sm text-muted">No species or groups found.</p>
        <p v-if="inPlaces && placeFailed" class="px-5 py-2.5 text-sm text-muted">
          Place search is unavailable right now.
        </p>
        <p v-if="liveFailed && !inPlaces" class="border-t border-border px-5 py-1.5 text-xs text-subtle">
          Live species search is busy; showing saved names only.
        </p>
        <OmniboxHintBar
          v-if="options.length && !isIdle"
          :enter-label="enterLabel"
          :can-open-about="!!previewHit && openings[0]?.id !== 'about'"
          :switch-label="isSwitchHighlighted ? undefined : inPlaces ? 'Species' : 'Places'"
        />
      </div>
      <TaxonPreview
        v-if="previewHit"
        class="preview-panel"
        :hit="previewHit"
        :href="aboutHref(previewHit)"
        :openings="openings"
        :has-no-richness="hasNoRichness"
        @open="onOpeningPicked(previewHit, $event)"
      />
    </div>
    <p class="sr-only" aria-live="polite">
      {{ open && !isIdle ? `${taxa.length} species ${pluralise(taxa.length, 'result')}` : '' }}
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

.group-label {
  padding: 0.5rem 1.25rem 0.25rem;
}

.group-label.is-inset {
  padding-inline: 0.625rem;
}

/* Only where there is likely a keyboard, as the hint bar. Doubled, to win over the hint's own display. */
.shortcut-hint.shortcut-hint {
  display: none;
}

@media (min-width: 640px) and (hover: hover) {
  .shortcut-hint.shortcut-hint {
    display: inline-grid;
  }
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
    overflow-y: auto; /* a short window can't fit every choice */
    overscroll-behavior: contain;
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
