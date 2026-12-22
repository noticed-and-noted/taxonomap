<script setup lang="ts">
/**
 * A list of counts as rows: each name, a bar against the most recorded, and its records. A row with an `href` opens it
 * in a new tab; with `isPickable`, clicking a row picks it, and picking it again lets it go.
 */
import ListRow from '~/components/atoms/ListRow.vue';
import { compact } from '~/lib/format';
import type { PlotBar } from '~/lib/species/charts';

const props = defineProps<{ bars: readonly PlotBar[]; isPickable?: boolean }>();
const picked = defineModel<string | null>('picked', { default: null });

/** Shortest bar, as a share of the most recorded, so a small count still shows one. */
const MIN_BAR_SHARE = 0.03;

const barWidth = (count: number) => `${Math.max(MIN_BAR_SHARE, count / props.bars[0]!.value) * 100}%`;

/** Picks a row, or lets go of the one already picked. */
function toggle(label: string) {
  picked.value = picked.value === label ? null : label;
}
</script>

<template>
  <ul>
    <li v-for="bar in bars" :key="bar.label">
      <ListRow
        :as="bar.href ? 'a' : isPickable ? 'button' : 'div'"
        is-dense
        :href="bar.href"
        :target="bar.href && '_blank'"
        :rel="bar.href && 'noopener'"
        :is-selected="picked === bar.label"
        :aria-pressed="isPickable ? picked === bar.label : undefined"
        @click="isPickable && toggle(bar.label)"
      >
        {{ bar.label }}
        <template #trailing>
          <span class="h-1 w-16 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <span class="block h-full rounded-full bg-(--ramp-4)" :style="{ width: barWidth(bar.value) }"></span>
          </span>
          <span class="w-11 text-right">{{ compact(bar.value) }}<span class="sr-only"> records</span></span>
        </template>
      </ListRow>
    </li>
  </ul>
</template>
