<script lang="ts">
/** One value a picker offers, with its records under the other filters. */
export interface Suggestion {
  key: string;
  title: string;
  count: number;
  /** Tells apart titles that are the same. */
  detail?: string;
}
</script>

<script setup lang="ts">
/**
 * A multi-select filter fed by a search (publishers, recorders): type to search, or
 * focus the empty box to list the biggest, and pick several. Each suggestion shows how
 * many records it has under the other filters. ARIA 1.2 combobox, as in TaxaPicker,
 * and the picked values in a SelectedList.
 */
import { computed, nextTick, onScopeDispose, ref, useId, useTemplateRef } from 'vue';
import { compact } from '~/lib/format';
import { debounce, SEARCH_DEBOUNCE_MS } from '~/lib/util/debounce';
import DotTag from '../atoms/DotTag.vue';
import SearchInput from './SearchInput.vue';
import SelectedList from './SelectedList.vue';

const props = withDefaults(
  defineProps<{
    /** The field's label, e.g. "Publisher". */
    label: string;
    /** What the values are, lower case, e.g. "publishers". */
    plural: string;
    selected: readonly { key: string; name: string }[];
    max: number;
    search: (text: string, signal: AbortSignal) => Promise<Suggestion[]>;
    /** False hides the search band while another picker's band is in use; the picks still show. */
    isSearchShown?: boolean;
    /** What each suggestion's count is of. */
    counted?: string;
  }>(),
  { isSearchShown: true, counted: 'records' },
);

const emit = defineEmits<{ pick: [suggestion: Suggestion]; remove: [key: string] }>();

defineSlots<{ scope?(): unknown }>();

/** Shorter queries match most of GBIF, so they aren't sent. */
const MIN_QUERY_LENGTH = 2;

const uniqueId = useId();
const listId = `${uniqueId}-list`;

const query = ref('');
const suggestions = ref<Suggestion[]>([]);
const loading = ref(false);
const isFocused = ref(false);
const failed = ref(false);
const active = ref(-1);
const searchInput = useTemplateRef('searchInput');
let abort: AbortController | undefined;

const isFull = computed(() => props.selected.length >= props.max);
const placeholder = computed(() => {
  if (isFull.value) return `Up to ${props.max} at once`;
  return props.selected.length ? `Add another ${props.plural.replace(/s$/, '')}` : `Search ${props.plural}`;
});
const options = computed(() => {
  const pickedKeys = new Set(props.selected.map((item) => item.key));
  return suggestions.value.filter((suggestion) => !pickedKeys.has(suggestion.key));
});
const isBrowsing = computed(() => isFocused.value && query.value.trim() === '');
const isOpen = computed(
  () => (isBrowsing.value || query.value.trim().length >= MIN_QUERY_LENGTH) && !isFull.value && !loading.value,
);
const activeId = computed(() => (active.value >= 0 ? `${uniqueId}-opt-${active.value}` : undefined));

const runSearch = debounce(async (text: string) => {
  const controller = new AbortController();
  abort = controller;
  try {
    suggestions.value = await props.search(text, controller.signal);
  } catch (error) {
    // Aborted: a newer search has taken over.
    if (controller.signal.aborted || (error as Error).name === 'AbortError') return;
    suggestions.value = [];
    failed.value = true;
  }
  loading.value = false;
}, SEARCH_DEBOUNCE_MS);

onScopeDispose(() => {
  runSearch.cancel();
  abort?.abort();
});

/** Start a search for the box's text; an empty focused box lists the biggest; else close the list. */
function onInput() {
  active.value = -1;
  abort?.abort();
  failed.value = false;
  const text = query.value.trim();
  loading.value = isBrowsing.value || text.length >= MIN_QUERY_LENGTH;
  if (loading.value) runSearch(text);
  else runSearch.cancel();
}

/** Add a suggestion to the filter and empty the box for the next one. */
function pick(suggestion: Suggestion) {
  emit('pick', suggestion);
  query.value = '';
  onInput();
}

/** A click on an option: pick it and leave the box, or its empty, focused state would list the biggest again. */
function pickByClick(suggestion: Suggestion) {
  pick(suggestion);
  searchInput.value?.input?.blur();
}

/** Move the highlighted option up or down, wrapping at the ends. */
function move(delta: number) {
  const count = options.value.length;
  if (!count) return;
  active.value = (active.value + delta + count) % count;
  nextTick(() => document.getElementById(activeId.value ?? '')?.scrollIntoView({ block: 'nearest' }));
}

/** Arrow keys move through the options, Enter picks one, Escape empties the box. */
function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    move(event.key === 'ArrowDown' ? 1 : -1);
  } else if (event.key === 'Enter') {
    const suggestion = options.value[active.value] ?? (options.value.length === 1 ? options.value[0] : undefined);
    if (!suggestion) return;
    event.preventDefault();
    pick(suggestion);
  } else if (event.key === 'Escape' && query.value) {
    // Clear the search first; a second Escape closes the flyout.
    event.stopPropagation();
    query.value = '';
    onInput();
  }
}
</script>

<template>
  <!-- display: contents, so a wrapper can order the band above every picker's picks. -->
  <div class="suggest-picker">
    <div v-if="isSearchShown" class="search relative">
      <label :for="`${uniqueId}-input`" class="sr-only">{{ label }}</label>
      <SearchInput
        :id="`${uniqueId}-input`"
        ref="searchInput"
        v-model="query"
        strip
        role="combobox"
        autocomplete="off"
        :placeholder="placeholder"
        :disabled="isFull"
        :loading="loading"
        :loading-label="`Looking up ${plural}`"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        aria-autocomplete="list"
        :aria-activedescendant="activeId"
        @input="onInput"
        @focus="
          isFocused = true;
          onInput();
        "
        @blur="isFocused = false"
        @keydown="onKey"
      >
        <template v-if="$slots.scope" #trailing><slot name="scope" /></template>
      </SearchInput>

      <Transition name="unroll">
        <ul v-show="isOpen" :id="listId" role="listbox" class="picker-options" :aria-label="`${label} suggestions`">
          <li
            v-for="(suggestion, index) in options"
            :id="`${uniqueId}-opt-${index}`"
            :key="suggestion.key"
            role="option"
            class="picker-option"
            :class="{ active: index === active }"
            :aria-selected="index === active"
            @mousedown.prevent
            @click="pickByClick(suggestion)"
            @mousemove="active = index"
          >
            <span class="min-w-0 truncate">
              {{ suggestion.title }}
              <span v-if="suggestion.detail" class="text-xs text-muted">{{ suggestion.detail }}</span>
            </span>
            <span class="shrink-0 text-xs tabular-nums text-muted">
              {{ compact(suggestion.count) }}<span class="sr-only"> {{ counted }}</span>
            </span>
          </li>
          <li v-if="!options.length" class="picker-option-note" role="presentation">
            {{ failed ? `Searching ${plural} is unavailable. Try again shortly.` : 'Nothing found' }}
          </li>
        </ul>
      </Transition>
    </div>

    <SelectedList
      class="picks"
      :items="selected"
      :label="`Selected ${plural}`"
      :remove-label="(item) => `Remove ${item.name}`"
      @remove="(key) => emit('remove', key)"
    >
      <template #default="{ item }">
        <span class="min-w-0 truncate" :title="item.name">{{ item.name }}</span>
        <DotTag class="ml-auto shrink-0">{{ label }}</DotTag>
      </template>
    </SelectedList>
  </div>
</template>

<style scoped>
.suggest-picker {
  display: contents;
}
.search {
  order: -1;
}
</style>
