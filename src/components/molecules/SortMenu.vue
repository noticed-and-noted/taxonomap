<script setup lang="ts" generic="Field extends string">
/**
 * A list's sort button and menu: a row per field, the one in use ticked with its direction. Picking it again
 * reverses it; picking another starts that field in its own direction (see pickSort). Arrows move between rows.
 */
import { computed } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { pickSort, type ListSort, type SortField } from '~/lib/list-sort';
import IconMenu from './IconMenu.vue';

const ROW_STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const props = defineProps<{
  /** The button's accessible name, such as "Sort records". */
  label: string;
  fields: readonly SortField<Field>[];
}>();
const sort = defineModel<ListSort<Field>>({ required: true });

/** The default sort is the first field in its starting direction; anything else marks the button. */
const isActive = computed(() => {
  const first = props.fields[0];
  return !!first && (sort.value.field !== first.value || sort.value.isDescending !== first.startsDescending);
});

/** The words for a field's direction in use. */
const directionOf = (field: SortField<Field>) => (sort.value.isDescending ? field.descending : field.ascending);

/** Arrows move between the rows, wrapping at either end. */
function onRowKey(event: KeyboardEvent) {
  const delta = ROW_STEP_KEYS[event.key];
  const menu = event.currentTarget as HTMLElement;
  if (!delta) return;
  event.preventDefault();
  const rows = [...menu.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  const current = rows.indexOf(document.activeElement as HTMLElement);
  rows[(current + delta + rows.length) % rows.length]?.focus();
}
</script>

<template>
  <IconMenu :label="label" icon="sort" :is-active="isActive">
    <div role="menu" :aria-label="label" class="p-1.5" @keydown="onRowKey">
      <button
        v-for="field in fields"
        :key="field.value"
        type="button"
        role="menuitemradio"
        :aria-checked="field.value === sort.field"
        :data-autofocus="field.value === sort.field || undefined"
        class="flex h-9 w-full items-center gap-2 rounded-md border-b-2 border-transparent bg-clip-padding px-2 text-left text-sm outline-none max-md:h-12 max-md:gap-3 max-md:px-3 max-md:text-[0.9375rem] hover:bg-surface-3 focus-visible:bg-surface-3"
        @click="sort = pickSort(sort, field)"
      >
        <span class="w-4 shrink-0 text-accent">
          <UiIcon v-if="field.value === sort.field" name="check" size="1rem" />
        </span>
        <span class="flex-1">{{ field.label }}</span>
        <span v-if="field.value === sort.field" class="flex items-center gap-1 text-xs text-muted">
          {{ directionOf(field) }}
          <UiIcon :name="sort.isDescending ? 'arrow-down' : 'arrow-up'" class="text-accent" />
        </span>
      </button>
    </div>

    <template #hints>
      <span class="flex items-center gap-1"><KeyHint keys="↑↓" />Move</span>
      <span class="flex items-center gap-1"><KeyHint keys="↵" />Select / reverse</span>
    </template>
  </IconMenu>
</template>
