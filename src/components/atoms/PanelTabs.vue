<script setup lang="ts" generic="Value extends string">
/**
 * A window's pill tabs: a 44 px row ruled off below, each tab a 30 px pill with its count, the chosen one lifted to
 * `--surface-3`. The left and right arrows move between them, as ARIA tabs do. On phones the tabs split the width
 * at 48 px, each fill reaching the band's edges. The `end` slot holds a note or button at the row's right.
 * Each tab is `{idPrefix}-tab-{value}` and controls `{idPrefix}-panel-{value}`.
 */
import { compact } from '~/lib/format';

export interface PanelTab<TabValue extends string> {
  value: TabValue;
  label: string;
  /** Shown after the label in compact form; null while counting. */
  count?: number | null;
}

const props = defineProps<{
  tabs: readonly PanelTab<Value>[];
  /** The tab list's accessible name. */
  label: string;
  idPrefix: string;
}>();
const selected = defineModel<Value>({ required: true });

const STEP_KEYS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

/** Arrow keys pick the next or previous tab and focus it. */
function onKey(event: KeyboardEvent) {
  const step = STEP_KEYS[event.key];
  if (!step) return;
  event.preventDefault();
  const values = props.tabs.map((tab) => tab.value);
  const next = values[(values.indexOf(selected.value) + step + values.length) % values.length]!;
  selected.value = next;
  (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`#${props.idPrefix}-tab-${next}`)?.focus();
}
</script>

<template>
  <div class="panel-tabs" :class="{ 'has-end': $slots.end }">
    <div role="tablist" :aria-label="label" class="tab-list" @keydown="onKey">
      <button
        v-for="tab in tabs"
        :id="`${idPrefix}-tab-${tab.value}`"
        :key="tab.value"
        role="tab"
        type="button"
        class="tab"
        :aria-selected="selected === tab.value"
        :aria-controls="`${idPrefix}-panel-${tab.value}`"
        :tabindex="selected === tab.value ? 0 : -1"
        @click="selected = tab.value"
      >
        {{ tab.label }}
        <span v-if="tab.count != null" class="count">{{ compact(tab.count) }}</span>
      </button>
    </div>
    <div v-if="$slots.end" class="end"><slot name="end" /></div>
  </div>
</template>

<style scoped>
.panel-tabs {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  height: 2.75rem;
  padding: 0 0.625rem;
  border-bottom: 1px solid var(--border);
}

.tab-list {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.tab {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 1.875rem;
  padding: 0 0.625rem;
  border-radius: var(--radius);
  color: var(--text-muted);
  font-size: 0.8125rem;
  white-space: nowrap;
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.tab:hover {
  background: var(--surface-2);
  color: var(--text);
}

.tab[aria-selected='true'] {
  background: var(--surface-3);
  color: var(--text);
}

.count {
  color: var(--text-subtle);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.end {
  display: flex;
  align-items: center;
  gap: 0.125rem;
  min-width: 0;
  margin-left: auto;
  color: var(--text-subtle);
  font-size: 0.75rem;
}

@media (max-width: 767px) {
  .panel-tabs {
    height: 3rem;
    padding: 0;
  }

  .tab-list {
    display: grid;
    flex: 1;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    gap: 0;
    height: 100%;
  }

  .tab {
    justify-content: center;
    height: 100%;
    border-radius: 0;
    font-size: 0.875rem;
  }

  .end {
    padding: 0 0.5rem;
  }
}
</style>
