<script setup lang="ts">
/**
 * One row of a window's list, in the results panel's anatomy: a leading photo or icon tile (`leading`), the title
 * (default slot) over a subtitle (`subtitle`), and accessories at the right (`trailing`: a bar and count, tags, a
 * chevron, a keycap). Rounded with no rules between rows; hover and the keyboard highlight (`isHighlighted`) share
 * `--surface-2`, a picked row (`isSelected`) takes `--accent-soft`. 48 px, 36 px `isDense`, 56 px on phones.
 * It renders as a button unless `as` names another element (a `div` for a row holding its own buttons, an `li`
 * for a listbox option); attributes and listeners go on that element.
 */
withDefaults(
  defineProps<{
    as?: 'button' | 'div' | 'li' | 'a';
    isHighlighted?: boolean;
    isSelected?: boolean;
    isDense?: boolean;
  }>(),
  { as: 'button' },
);
</script>

<template>
  <component
    :is="as"
    :type="as === 'button' ? 'button' : undefined"
    class="list-row"
    :class="{ 'is-highlighted': isHighlighted, 'is-selected': isSelected, 'is-dense': isDense }"
  >
    <slot name="leading" />
    <span class="text">
      <span class="title"><slot /></span>
      <span v-if="$slots.subtitle" class="subtitle"><slot name="subtitle" /></span>
    </span>
    <span v-if="$slots.trailing" class="trailing"><slot name="trailing" /></span>
  </component>
</template>

<style scoped>
.list-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3rem;
  padding: 0.375rem 0.5rem;
  border-radius: var(--radius-lg);
  color: var(--text);
  font-size: 0.875rem;
  text-align: left;
  text-decoration: none;
  transition: background-color var(--dur-fast) var(--ease);
}

:is(button, a).list-row,
li.list-row {
  cursor: pointer;
}

.list-row.is-dense {
  min-height: 2.25rem;
}

@media (hover: hover) {
  :is(button, a, li).list-row:hover {
    background: var(--surface-2);
  }
}

.list-row.is-highlighted {
  background: var(--surface-2);
}

.list-row.is-selected {
  background: var(--accent-soft);
}

.list-row:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}

.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.title,
.subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subtitle {
  color: var(--text-subtle);
  font-size: 0.8125rem;
}

.trailing {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.625rem;
  color: var(--text-muted);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 767px) {
  .list-row:not(.is-dense) {
    min-height: 3.5rem;
  }

  .list-row.is-dense {
    min-height: 2.75rem;
  }
}
</style>
