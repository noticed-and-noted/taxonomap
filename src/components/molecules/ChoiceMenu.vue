<script setup lang="ts" generic="Value extends string | number">
/**
 * A setting's menu: a text button naming the choice in use ("5 km") that opens a popover of ticked rows, each with
 * an optional count at the right (a shimmer while it is `null`). Arrows move between the rows; it emits `open` as it
 * opens, so the counts can load then.
 */
import KeyHint from '~/components/atoms/KeyHint.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { compact } from '~/lib/format';
import IconMenu from './IconMenu.vue';

/** One row of the menu. */
export interface MenuChoice<ChoiceValue> {
  value: ChoiceValue;
  label: string;
  /** Shown at the right in compact form: undefined for none, null while it loads. */
  count?: number | null;
}

defineProps<{
  /** The button's accessible name and the popover's, such as "Radius". */
  label: string;
  /** The button's text, naming the choice in use. */
  text: string;
  /** A small heading over the rows, such as "Within". */
  heading?: string;
  /** What the counts are, for the heading's right end, such as "Species". */
  countLabel?: string;
  choices: readonly MenuChoice<Value>[];
}>();
const picked = defineModel<Value>({ required: true });
const emit = defineEmits<{ open: [] }>();

const ROW_STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

/** Arrows move between the rows, wrapping at either end. */
function onRowKey(event: KeyboardEvent) {
  const delta = ROW_STEP_KEYS[event.key];
  if (!delta) return;
  event.preventDefault();
  const rows = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  const current = rows.indexOf(document.activeElement as HTMLElement);
  rows[(current + delta + rows.length) % rows.length]?.focus();
}
</script>

<template>
  <IconMenu :label="label" :text="text" @open="emit('open')">
    <template #default="{ close }">
      <p v-if="heading" class="flex justify-between px-3.5 pt-2.5 pb-1 text-xs text-muted" aria-hidden="true">
        <span>{{ heading }}</span><span v-if="countLabel">{{ countLabel }}</span>
      </p>
      <div role="menu" :aria-label="label" class="p-1.5" @keydown="onRowKey">
        <button
          v-for="choice in choices"
          :key="choice.value"
          type="button"
          role="menuitemradio"
          :aria-checked="choice.value === picked"
          :data-autofocus="choice.value === picked || undefined"
          class="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none max-md:h-12 max-md:gap-3 max-md:px-3 max-md:text-[0.9375rem] hover:bg-surface-3 focus-visible:bg-surface-3"
          @click="
            picked = choice.value;
            close();
          "
        >
          <span class="w-4 shrink-0 text-accent">
            <UiIcon v-if="choice.value === picked" name="check" size="1rem" />
          </span>
          <span class="flex-1">{{ choice.label }}</span>
          <SkeletonBlock v-if="choice.count === null" width="2rem" height="0.75rem" />
          <span v-else-if="choice.count !== undefined" class="text-xs text-subtle tabular-nums">
            {{ compact(choice.count) }}
          </span>
        </button>
      </div>
    </template>

    <template #hints>
      <span class="flex items-center gap-1"><KeyHint keys="↑↓" />Move</span>
      <span class="flex items-center gap-1"><KeyHint keys="↵" />Select</span>
      <span class="flex items-center gap-1"><KeyHint keys="esc" />Close</span>
    </template>
  </IconMenu>
</template>
