<script lang="ts">
/** One figure in the strip: its name, its value (null while it loads) and what the skeleton says meanwhile. */
export interface StatCell {
  label: string;
  /** More of the name, dropped when the strip folds ("Latest" + " record"). */
  labelMore?: string;
  value: string | null;
  loadingLabel: string;
  /** The skeleton's width, near the loaded figure's so the line doesn't shift or wrap; 4rem when left out. */
  loadingWidth?: string;
  /** A line under the figure, when no `extra-` slot fills it. */
  detail?: string | undefined;
}
</script>

<script setup lang="ts">
/**
 * A window's stats strip: three figures (or two), 18 px medium and tabular, each over a line of detail (its `detail`, or the
 * `extra-0` to `extra-2` slots for richer ones, such as a trend). In a short panel (the `results` container under 40rem tall) it folds to one
 * line of the figures, without their detail, to leave room for the list, each label and figure moving to its place.
 * The `value-0` to `value-2` slots draw a figure as more than text, once it has loaded.
 */
import { ref, useId } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import { useStripFold } from '~/composables/useStripFold';

defineProps<{
  cells: readonly StatCell[];
  /** Always the one line of figures, however tall the panel is. */
  isThin?: boolean;
}>();

const strip = ref<HTMLElement>();
const { isFolded, isAnimating } = useStripFold(strip);
const stripId = useId();

/** A part's view-transition name while the strip folds or unfolds; nothing otherwise, so no other transition takes it. */
function transitionStyle(part: string) {
  return isAnimating.value ? { viewTransitionName: `${stripId}-${part}` } : undefined;
}
</script>

<template>
  <dl
    ref="strip"
    class="stats-strip grid shrink-0 border-b border-border"
    :class="[cells.length === 2 ? 'grid-cols-2' : 'grid-cols-[1fr_1fr_1.4fr]', { 'is-folded': isThin || isFolded }]"
    :style="transitionStyle('strip')"
    aria-live="polite"
  >
    <div
      v-for="(cell, index) in cells"
      :key="cell.label"
      class="stat min-w-0 py-3 pr-2 pl-4"
      :class="{ 'border-l border-border': index }"
    >
      <dt class="stat-text text-xs text-subtle" :style="transitionStyle(`label-${index}`)">
        {{ cell.label }}<span v-if="cell.labelMore" class="stat-long">{{ cell.labelMore }}</span>
      </dt>
      <dd
        class="stat-value stat-text mt-0.5 truncate has-[a]:overflow-visible text-lg leading-tight font-medium tabular-nums"
        :style="transitionStyle(`value-${index}`)"
      >
        <SkeletonBlock
          v-if="cell.value === null"
          class="stat-skeleton"
          height="1em"
          :width="cell.loadingWidth ?? '4rem'"
          :label="cell.loadingLabel"
        />
        <slot v-else :name="`value-${index}`">{{ cell.value }}</slot>
      </dd>
      <dd
        v-if="$slots[`extra-${index}`] || cell.detail"
        class="stat-extra h-4 truncate text-xs leading-4 text-muted tabular-nums"
      >
        <slot :name="`extra-${index}`">{{ cell.detail }}</slot>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
/* The transition's classes (global.css): the strip clips what fades, the text scales without stretching. */
.stats-strip {
  view-transition-class: stats-strip;
}

.stat-text {
  view-transition-class: stats-text;
}

/* Inline on the figure's own line, so loading keeps the strip's height and baseline, folded or not. */
.stat-skeleton {
  display: inline-block;
  vertical-align: text-bottom;
}

/* Folded (useStripFold, or always when thin): one line of the figures. */
.stats-strip.is-folded {
  display: flex;
  align-items: baseline;
  gap: 1rem;
  padding: 0.5rem 1rem;
  white-space: nowrap;
}

.is-folded .stat {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
  padding: 0;
  border-left: 0;
}

/* Only the last figure gives way, so the first ones stay whole on a narrow phone. */
.is-folded .stat:not(:last-child) {
  flex-shrink: 0;
}

.is-folded .stat-value {
  margin: 0;
  font-size: 0.875rem;
}

.is-folded .stat-long,
.is-folded .stat-extra {
  display: none;
}
</style>
