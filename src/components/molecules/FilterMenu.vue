<script setup lang="ts" generic="Value extends string | number | null">
/**
 * A list's filter button and its command list, Raycast-style: a box that narrows the choices as you type, then the
 * choices with their record counts. Arrows move the highlight, Enter picks it and closes, Escape closes.
 */
import { computed, ref, useId, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { normalise } from '~/lib/data/name-index';
import { compact } from '~/lib/format';
import IconMenu from './IconMenu.vue';

export interface FilterChoice<ChoiceValue> {
  value: ChoiceValue;
  label: string;
  /** Records behind the choice. */
  count?: number;
}

const STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const props = defineProps<{
  /** The button's accessible name, such as "Filter by group". */
  label: string;
  /** The search box's placeholder. */
  placeholder: string;
  /** Shown when nothing matches the typed text. */
  noMatchText: string;
  /** The first choice is the default (all), which leaves the button unmarked. */
  choices: readonly FilterChoice<Value>[];
}>();
const picked = defineModel<Value>({ required: true });

const uniqueId = useId();
const query = ref('');
const activeIndex = ref(0);

const shownChoices = computed(() => {
  const needle = normalise(query.value);
  return needle ? props.choices.filter((choice) => normalise(choice.label).includes(needle)) : props.choices;
});
const isActive = computed(() => props.choices.length > 0 && picked.value !== props.choices[0]?.value);
const optionId = (index: number) => `${uniqueId}-choice-${index}`;

watch(query, () => (activeIndex.value = 0));

/** Picks a choice, clears the box and closes the list. */
function pick(value: Value, close: () => void) {
  picked.value = value;
  query.value = '';
  close();
}

/** Arrows move the highlight, wrapping at either end; Enter picks it. */
function onKey(event: KeyboardEvent, close: () => void) {
  const delta = STEP_KEYS[event.key];
  const count = shownChoices.value.length;
  if (delta && count) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + delta + count) % count;
    document.getElementById(optionId(activeIndex.value))?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'Enter') {
    // Or the Enter goes on to the button that gets focus back, which reopens the list.
    event.preventDefault();
    const choice = shownChoices.value[activeIndex.value];
    if (choice) pick(choice.value, close);
  }
}
</script>

<template>
  <IconMenu :label="label" icon="filter" :is-active="isActive">
    <template #default="{ close }">
      <label class="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3 max-md:h-12 max-md:px-4">
        <UiIcon name="search" class="text-subtle" />
        <span class="sr-only">{{ label }}</span>
        <input
          v-model="query"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-expanded="true"
          :aria-controls="`${uniqueId}-list`"
          :aria-activedescendant="shownChoices.length ? optionId(activeIndex) : undefined"
          :placeholder="placeholder"
          data-autofocus
          class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle max-md:text-base"
          @keydown="onKey($event, close)"
        />
      </label>
      <ul
        :id="`${uniqueId}-list`"
        role="listbox"
        :aria-label="label"
        class="max-h-64 overflow-y-auto overscroll-contain p-1.5 max-md:max-h-none max-md:flex-1"
      >
        <li
          v-for="(choice, index) in shownChoices"
          :id="optionId(index)"
          :key="String(choice.value)"
          role="option"
          :aria-selected="choice.value === picked"
          class="flex h-9 cursor-pointer items-center gap-2 rounded-md border-b-2 border-transparent bg-clip-padding px-2 text-sm max-md:h-12 max-md:gap-3 max-md:px-3 max-md:text-[0.9375rem]"
          :class="{ 'bg-surface-3': index === activeIndex }"
          @mousedown.prevent
          @mouseenter="activeIndex = index"
          @click="pick(choice.value, close)"
        >
          <span class="w-4 shrink-0 text-accent">
            <UiIcon v-if="choice.value === picked" name="check" size="1rem" />
          </span>
          <span class="min-w-0 flex-1 truncate">{{ choice.label }}</span>
          <span v-if="choice.count !== undefined" class="shrink-0 text-xs text-subtle tabular-nums">
            {{ compact(choice.count) }}
          </span>
        </li>
        <li v-if="!shownChoices.length" class="px-2 py-2 text-sm text-muted">{{ noMatchText }}</li>
      </ul>
    </template>

    <template #hints>
      <span class="flex items-center gap-1"><KeyHint keys="↑↓" />Move</span>
      <span class="flex items-center gap-1"><KeyHint keys="↵" />Select</span>
      <span class="ml-auto flex items-center gap-1"><KeyHint keys="esc" />Close</span>
    </template>
  </IconMenu>
</template>
