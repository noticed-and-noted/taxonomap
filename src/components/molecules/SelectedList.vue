<script lang="ts">
/** Past this many rows, the list scrolls: its box holds three and a half. */
export const SCROLL_AFTER = 3;
</script>

<script setup lang="ts" generic="Item extends { key: string | number }">
/**
 * The picked values of a multi-select filter (taxa, publishers, recorders): a "Picked" section head with the count,
 * then a dense accent row for each, with a remove button. Nothing shows while none is picked. The default slot fills
 * a row; past SCROLL_AFTER rows the list scrolls, and a newly added row is brought into view.
 */
import { nextTick, ref, watch } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';

const props = defineProps<{
  items: readonly Item[];
  /** Accessible name for the list, e.g. "Selected taxa". */
  label: string;
  removeLabel: (item: Item) => string;
}>();

defineSlots<{ default(slotProps: { item: Item }): unknown }>();

const emit = defineEmits<{ remove: [key: Item['key']] }>();

const list = ref<HTMLUListElement>();

// The rows follow their keys' order, so a new one can land out of view once the list scrolls.
watch(
  () => props.items.map((item) => item.key),
  async (next, previous) => {
    const added = next.find((key) => !previous.includes(key));
    if (added === undefined) return;
    await nextTick();
    revealRow(added);
  },
);

/** Scrolls the list, and only the list, to show a row: scrollIntoView would move the sheet around it too. */
function revealRow(key: Item['key']) {
  const row = list.value?.querySelector(`[data-key="${CSS.escape(String(key))}"]`);
  if (!list.value || !row) return;

  const rowBounds = row.getBoundingClientRect();
  const listBounds = list.value.getBoundingClientRect();
  list.value.scrollTop +=
    Math.min(0, rowBounds.top - listBounds.top) + Math.max(0, rowBounds.bottom - listBounds.bottom);
}
</script>

<template>
  <section v-if="items.length" class="selected">
    <ListSection title="Picked" :detail="items.length" aria-hidden="true" />
    <ul
      ref="list"
      class="selected-list space-y-0.5"
      :class="{ scrolls: items.length > SCROLL_AFTER }"
      :aria-label="`${label} (${items.length})`"
    >
      <li v-for="item in items" :key="item.key" :data-key="item.key" class="selected-row">
        <span class="flex min-w-0 flex-1 items-center gap-2">
          <slot :item="item" />
        </span>
        <button type="button" class="remove-btn" :aria-label="removeLabel(item)" @click="emit('remove', item.key)">
          <UiIcon name="close" size="0.875rem" />
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* Reaching into the body's padding, as a window's rows do. */
.selected {
  margin-inline: -0.5rem;
}

/* Three and a half rows, then it scrolls. */
.selected-list.scrolls {
  max-height: 8.25rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.selected-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.25rem;
  padding: 0 0.25rem 0 0.75rem;
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
  font-size: 0.875rem;
}

.remove-btn {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: var(--radius);
  color: var(--text-muted);
}
/* Only the cross takes colour: a neutral fill clashes with the row's accent tint. */
.remove-btn:hover {
  color: var(--accent);
}
</style>
