<script setup lang="ts">
/**
 * The guess box: species by any common name or the scientific one, from the search index, GBIF and the game's own
 * list. Picking one is the guess. ARIA 1.2 combobox, as TaxaPicker.
 */
import { computed, nextTick, ref, useId } from 'vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { useNameSearch } from '~/composables/useNameSearch';
import type { NameHit } from '~/lib/gbif';
import { suggestedSpecies } from '~/lib/range-reveal/search';

const props = defineProps<{ guessedKeys: ReadonlySet<number | null>; isChecking: boolean }>();
const emit = defineEmits<{ guess: [hit: NameHit] }>();

const MAX_OPTIONS = 12;
const MIN_QUERY_LENGTH = 2;
const uniqueId = useId();
const listId = `${uniqueId}-list`;

const query = ref('');
const active = ref(-1);
const { hits, loading, answered, search, settle } = useNameSearch({
  max: 40,
  order: (found) => found.filter(({ rank }) => rank === 'SPECIES'),
});

const options = computed(() => suggestedSpecies(hits.value, answered.value, props.guessedKeys, MAX_OPTIONS));
const isOpen = computed(
  () => query.value.trim().length >= MIN_QUERY_LENGTH && (options.value.length > 0 || !loading.value),
);
const activeId = computed(() => (active.value >= 0 ? `${uniqueId}-option-${active.value}` : undefined));

function onInput() {
  active.value = -1;
  search(query.value);
}

function pick(hit: NameHit) {
  if (props.isChecking) return;
  query.value = '';
  onInput();
  emit('guess', hit);
}

function move(delta: number) {
  const count = options.value.length;
  if (!count) return;
  active.value = (active.value + delta + count) % count;
  void nextTick(() => document.getElementById(activeId.value ?? '')?.scrollIntoView({ block: 'nearest' }));
}

/** Enter guesses the highlighted species, or the only one, once what's typed has answered. */
async function pickOnEnter() {
  const typed = query.value;
  await settle();
  if (query.value !== typed) return;
  const hit = options.value[active.value] ?? (options.value.length === 1 ? options.value[0] : undefined);
  if (hit) pick(hit);
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    move(event.key === 'ArrowDown' ? 1 : -1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    void pickOnEnter();
  } else if (event.key === 'Escape' && query.value) {
    query.value = '';
    onInput();
  }
}
</script>

<template>
  <div class="guess-input">
    <label :for="`${uniqueId}-input`" class="sr-only">Guess the species</label>
    <SearchInput
      :id="`${uniqueId}-input`"
      v-model="query"
      strip
      role="combobox"
      autocomplete="off"
      placeholder="Guess the species"
      :readonly="isChecking"
      :loading="loading || isChecking"
      :loading-label="isChecking ? 'Checking your guess' : 'Looking up species names'"
      :aria-expanded="isOpen"
      :aria-controls="listId"
      aria-autocomplete="list"
      :aria-activedescendant="activeId"
      @input="onInput"
      @keydown="onKey"
    />
    <Transition name="unroll">
      <ul v-show="isOpen" :id="listId" role="listbox" class="picker-options" aria-label="Species suggestions">
        <li
          v-for="(hit, index) in options"
          :id="`${uniqueId}-option-${index}`"
          :key="hit.key"
          role="option"
          class="picker-option"
          :class="{ active: index === active }"
          :aria-selected="index === active"
          @mousedown.prevent
          @click="pick(hit)"
          @mousemove="active = index"
        >
          <NameSkeleton v-if="hit.isNamePending" />
          <span v-else class="min-w-0 truncate">
            <span v-if="hit.commonName">{{ hit.commonName }}</span>
            <span v-if="hit.matchedName" class="ml-1 text-muted">({{ hit.matchedName }})</span>
            <span class="sci-name" :class="hit.commonName ? 'ml-1.5 text-xs text-subtle' : ''">{{
              hit.scientificName
            }}</span>
          </span>
        </li>
        <li v-if="!options.length" class="picker-option-note" role="presentation">No species found by that name</li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
/* The list hangs over what follows. */
.guess-input {
  position: relative;
  z-index: 10;
}
</style>
