<script lang="ts">
/** One figure in the strip: its name, its value (null while it loads) and what the skeleton says meanwhile. */
export interface StatCell {
  label: string;
  /** More of the name, dropped when the strip folds ("Latest" + " record"). */
  labelMore?: string;
  value: string | null;
  loadingLabel: string;
  /** A line under the figure, when no `extra-` slot fills it. */
  detail?: string | undefined;
}
</script>

<script setup lang="ts">
/**
 * A window's stats strip: three figures, 18 px medium and tabular, each over a line of detail (its `detail`, or the
 * `extra-0` to `extra-2` slots for richer ones, such as a trend). In a short panel (the `results` container under 40rem tall) it folds to one
 * line of the figures, without their detail, to leave room for the list.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';

defineProps<{ cells: readonly StatCell[] }>();
</script>

<template>
  <dl class="stats-strip grid grid-cols-[1fr_1fr_1.4fr] border-b border-border" aria-live="polite">
    <div
      v-for="(cell, index) in cells"
      :key="cell.label"
      class="stat min-w-0 px-4 py-3"
      :class="{ 'border-l border-border': index }"
    >
      <dt class="text-xs text-subtle">
        {{ cell.label }}<span v-if="cell.labelMore" class="stat-long">{{ cell.labelMore }}</span>
      </dt>
      <dd class="stat-value mt-0.5 truncate text-lg leading-tight font-medium tabular-nums">
        <SkeletonBlock v-if="cell.value === null" height="1.5rem" width="4rem" :label="cell.loadingLabel" />
        <template v-else>{{ cell.value }}</template>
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
@container results (max-height: 40rem) {
  .stats-strip {
    display: flex;
    align-items: baseline;
    gap: 1rem;
    padding: 0.5rem 1rem;
    white-space: nowrap;
  }

  .stat {
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
    padding: 0;
    border-left: 0;
  }

  .stat-value {
    margin: 0;
    font-size: 0.875rem;
  }

  .stat-long,
  .stat-extra {
    display: none;
  }
}
</style>
