<script setup lang="ts">
/**
 * The record list's species filter: an ARIA 1.2 combobox over the cell's species. Names already known
 * match as you type; the name search adds species named nowhere here yet. Picking a species sets the
 * model to its key; emptying the box sets it back to '' (all species). With `strip`, the options hang as a
 * full-width sheet under the band, each a single line: the name, then its scientific name in italics.
 * The `actions` slot sits at the end of the box (SearchInput's `trailing`).
 */
import { computed, ref, useId, watch } from 'vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { useCellNameSearch } from '~/composables/useCellNameSearch';
import { useSettledQuery } from '~/composables/useSettledQuery';
import { normalise } from '~/lib/data/name-index';
import { compact } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import type { SpeciesRow } from '~/lib/species/groups';
import type { RecordNames } from './useRecordNames';

const MAX_OPTIONS = 8;
const STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const props = defineProps<{
  species: readonly SpeciesRow[];
  /** The area whose records are listed; changing it clears the box. */
  area: OccurrenceFilter | null;
  names: RecordNames;
  placeholder?: string | undefined;
  /** Draw the box as a band across the panel (SearchInput's `strip`), and the options as a sheet under it. */
  strip?: boolean;
}>();
/** The picked speciesKey, or '' for all species. */
const speciesKey = defineModel<number | ''>({ required: true });

const uniqueId = useId();
const query = ref('');
const isOpen = ref(false);
const activeIndex = ref(-1);
const nameSearch = useCellNameSearch({ query, species: () => props.species, area: () => props.area });

/** Whether a species' common or scientific name contains the typed text. */
function matchesQuery(row: SpeciesRow, needle: string) {
  if (!needle || nameSearch.matchedKeys.value.has(row.key)) return true;
  // Not the "Species 123" placeholder, which would match "sp".
  const scientific = props.names.hasScientificName(row) ? props.names.scientificNameOf(row) : undefined;
  return [props.names.commonNameOf(row), scientific].some(
    (name) => name !== undefined && normalise(name).includes(needle),
  );
}

const cellOptions = computed(() => {
  const needle = normalise(query.value);
  return props.species
    .filter((row) => matchesQuery(row, needle))
    .sort((left, right) => right.records - left.records)
    .slice(0, MAX_OPTIONS);
});
const options = computed(() => [...cellOptions.value, ...nameSearch.outside.value].slice(0, MAX_OPTIONS));
const activeId = computed(() => (activeIndex.value >= 0 ? `${uniqueId}-opt-${activeIndex.value}` : undefined));

// A request each, so typing names the options once it pauses.
const { settled: settledQuery, isSettling } = useSettledQuery(query);
watch([() => props.species, settledQuery, isOpen], async ([, text, open]) => {
  if (!open && !text.trim()) return;
  await props.names.nameOptions(cellOptions.value.map((option) => option.key));
});
const isNaming = computed(
  () =>
    props.names.pendingNames.value.size > 0 || nameSearch.loading.value || (!!query.value.trim() && isSettling.value),
);
const hasNoResults = computed(() => !!query.value.trim() && !options.value.length && !isNaming.value);
const showOptions = computed(() => isOpen.value && (options.value.length > 0 || hasNoResults.value));

// A species picked from outside (the results panel's "See its records") shows its name in the box.
watch(
  speciesKey,
  (key) => {
    const row = key === '' ? undefined : props.species.find((species) => species.key === key);
    if (row) query.value = props.names.labelOf(row);
  },
  { immediate: true },
);

// Another cell, area or filter: the picked species may not be there any more.
watch(
  () => JSON.stringify(props.area),
  () => (query.value = ''),
);

/** Picks a species (or none), closing the list. */
function pick(row: SpeciesRow | undefined) {
  speciesKey.value = row?.key ?? '';
  query.value = row ? props.names.labelOf(row) : '';
  isOpen.value = false;
  activeIndex.value = -1;
}

/** Typing reopens the list; emptying the box goes back to all species. */
function onInput() {
  isOpen.value = true;
  activeIndex.value = -1;
  if (!query.value.trim() && speciesKey.value !== '') speciesKey.value = '';
}

/** Moves the highlight with the arrow keys, wrapping at either end. */
function stepActive(delta: number) {
  isOpen.value = true;
  const count = options.value.length;
  if (count) activeIndex.value = (activeIndex.value + delta + count) % count;
}

/** Enter picks the highlighted option, or the only one. */
function pickActive(event: KeyboardEvent) {
  const count = options.value.length;
  const option = options.value[activeIndex.value] ?? (count === 1 ? options.value[0] : undefined);
  if (!option) return;
  event.preventDefault();
  pick(option);
}

/** Combobox keys: arrows move, Enter picks, Escape closes the list (and only the list). */
function onKey(event: KeyboardEvent) {
  const delta = STEP_KEYS[event.key];
  if (delta) {
    event.preventDefault();
    stepActive(delta);
  } else if (event.key === 'Enter' && isOpen.value) {
    pickActive(event);
  } else if (event.key === 'Escape' && isOpen.value) {
    event.stopPropagation();
    isOpen.value = false;
  }
}
</script>

<template>
  <div class="relative text-sm">
    <label :for="`${uniqueId}-input`" class="sr-only">Filter records by species</label>
    <SearchInput
      :id="`${uniqueId}-input`"
      v-model="query"
      :loading="isNaming"
      role="combobox"
      autocomplete="off"
      :placeholder="placeholder ?? 'Filter by species'"
      :strip="strip"
      :disabled="!species.length"
      :aria-expanded="showOptions"
      :aria-controls="`${uniqueId}-list`"
      aria-autocomplete="list"
      :aria-activedescendant="activeId"
      @focus="isOpen = true"
      @blur="isOpen = false"
      @input="onInput"
      @keydown="onKey"
    >
      <template v-if="$slots.actions" #trailing><slot name="actions" /></template>
    </SearchInput>
    <!-- The strip's sheet unrolls from under the band; the boxed list just appears. -->
    <Transition :name="strip ? 'unroll' : ''">
      <ul
        v-show="showOptions"
        :id="`${uniqueId}-list`"
        role="listbox"
        class="options absolute inset-x-0 z-10 shadow"
        :class="{ strip }"
        aria-label="Species in this cell"
      >
        <li
          v-for="(option, index) in options"
          :id="`${uniqueId}-opt-${index}`"
          :key="option.key"
          role="option"
          class="option"
          :class="{ active: index === activeIndex }"
          :aria-selected="option.key === speciesKey"
          @mousedown.prevent="pick(option)"
        >
          <NameSkeleton v-if="nameSearch.namePendingKeys.value.has(option.key)" />
          <span v-else-if="strip" class="min-w-0 truncate">
            <span :class="{ 'sci-name': !names.commonNameOf(option) }">{{ names.labelOf(option) }}</span>
            <span
              v-if="names.commonNameOf(option) && names.hasScientificName(option)"
              class="sci-name ml-1.5 text-xs text-subtle"
              >{{ names.scientificNameOf(option) }}</span
            >
          </span>
          <span v-else class="min-w-0 truncate" :class="{ 'sci-name': !names.commonNameOf(option) }">{{
            names.labelOf(option)
          }}</span>
          <span class="shrink-0 tabular-nums" :class="strip ? 'text-xs text-muted' : 'text-[0.6875rem] text-subtle'">{{
            compact(option.records)
          }}</span>
        </li>
        <li v-if="hasNoResults" role="option" aria-disabled="true" class="option text-muted">No results found</li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.options {
  margin-top: 0.25rem;
  padding: 0.25rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
}
.option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.option.active,
.option:hover {
  background: var(--surface-2);
}

/* A sheet across the panel's full width (out over its 1rem padding), flush under the search band. */
.options.strip {
  margin: 0 -1rem;
  padding: 0.25rem 0.375rem;
  border: 0;
  border-bottom: 1px solid var(--border-strong);
  border-radius: 0;
  /* A step up from the panel, as the action bar and its menu are, so the sheet stands off the list behind it. */
  background: var(--surface-2);
}
.options.strip .option {
  height: 2.25rem;
  padding: 0 0.625rem;
  border-radius: var(--radius);
}
.unroll-enter-active,
.unroll-leave-active {
  transition:
    clip-path var(--dur) var(--ease),
    transform var(--dur) var(--ease),
    opacity var(--dur-fast) var(--ease);
}

.unroll-enter-from,
.unroll-leave-to {
  clip-path: inset(0 0 100% 0);
  transform: translateY(-0.5rem);
  opacity: 0;
}

.options.strip .option.active,
.options.strip .option:hover {
  background: var(--surface-3);
}
</style>
