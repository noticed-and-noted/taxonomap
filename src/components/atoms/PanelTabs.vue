<script setup lang="ts" generic="Value extends string">
/**
 * A window's pill tabs: a 44 px row ruled off below, each tab a 30 px pill with any count, the chosen one lifted to
 * `--surface-3`. The left and right arrows move between them, as ARIA tabs do. On phones the tabs split the width
 * at 48 px, each fill reaching the band's edges. Tabs too wide for the row tighten, or scroll sideways under a fade and
 * chevron once two thirds of one would be hidden. The `end` slot holds a note or button at the row's right.
 * Each tab is `{idPrefix}-tab-{value}` and controls `{idPrefix}-panel-{value}`.
 */
import { ref, watch } from 'vue';
import { useTabOverflow } from '~/composables/useTabOverflow';
import { compact } from '~/lib/format';
import UiIcon from './UiIcon.vue';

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

const tabList = ref<HTMLElement>();
const { isTight, fadeLeft, fadeRight, updateFades, scrollTabs, centreSelected } = useTabOverflow(
  tabList,
  () => props.tabs,
);
watch(selected, centreSelected, { flush: 'post' });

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
    <div class="tab-scroller">
      <div
        ref="tabList"
        role="tablist"
        :aria-label="label"
        class="tab-list"
        :class="{ 'is-tight': isTight, 'fade-left': fadeLeft, 'fade-right': fadeRight }"
        @keydown="onKey"
        @scroll.passive="updateFades"
      >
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
      <!-- For pointers only: the arrow keys already reach every tab. -->
      <button
        v-if="fadeLeft"
        type="button"
        class="chevron left-0"
        aria-hidden="true"
        tabindex="-1"
        @click="scrollTabs(-1)"
      >
        <UiIcon name="chevron-left" size="1rem" />
      </button>
      <button
        v-if="fadeRight"
        type="button"
        class="chevron right-0"
        aria-hidden="true"
        tabindex="-1"
        @click="scrollTabs(1)"
      >
        <UiIcon name="chevron-right" size="1rem" />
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

.tab-scroller {
  --chevron-width: 1.75rem;

  position: relative;
  min-width: 0;
  height: 100%;
}

/* Positioned, so a tab's offsetLeft is its place in the row. */
.tab-list {
  --fade-left: 0px;
  --fade-right: 0px;

  position: relative;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  height: 100%;
  overflow: auto hidden;
  scrollbar-width: none;
  scroll-behavior: smooth;
}

/* Clear under the chevron, then fading in over the same width again. */
.tab-list:is(.fade-left, .fade-right) {
  mask-image: linear-gradient(
    to right,
    transparent var(--fade-left),
    #000 calc(var(--fade-left) * 2),
    #000 calc(100% - var(--fade-right) * 2),
    transparent calc(100% - var(--fade-right))
  );
}

.tab-list.fade-left {
  --fade-left: var(--chevron-width);
}

.tab-list.fade-right {
  --fade-right: var(--chevron-width);
}

.chevron {
  position: absolute;
  inset-block: 0;
  display: grid;
  width: var(--chevron-width);
  place-items: center;
  color: var(--text-muted);
}

.chevron:hover {
  color: var(--text);
}

.tab {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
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

/* Inside, or the scroller clips it. */
.tab:focus-visible {
  outline-offset: -2px;
}

/* The box shrinks but the centred label doesn't, so the space comes out of the padding around it. */
.is-tight .tab {
  flex-shrink: 1;
  min-width: 0;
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

@media (prefers-reduced-motion: reduce) {
  .tab-list {
    scroll-behavior: auto;
  }
}

@media (max-width: 767px) {
  .panel-tabs {
    height: 3rem;
    padding: 0;
  }

  .tab-scroller {
    flex: 1;
  }

  .tab-list {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    gap: 0;
  }

  /* Equal columns would cut the longest label short. */
  .tab-list.is-tight {
    display: flex;
  }

  .tab {
    height: 100%;
    /* Roomy enough that tightened tabs still keep about 0.5rem a side. */
    padding: 0 0.75rem;
    border-radius: 0;
    font-size: 0.875rem;
  }

  .end {
    padding: 0 0.5rem;
  }
}
</style>
