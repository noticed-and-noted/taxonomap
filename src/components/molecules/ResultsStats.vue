<script setup lang="ts">
/**
 * The results panel's stats strip: how many records and species, and the busiest month, with the
 * records per month as small bars under the record count (the busiest one picked out).
 */
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import { compact, MONTH_NAMES, MONTHS } from '~/lib/format';

const props = defineProps<{
  /** Records matched, or null while counting. */
  count: number | null;
  /** Distinct species (GBIF's estimate), or null while counting. */
  speciesTotal: number | null;
  /** Records per calendar month, January first. */
  months: readonly number[];
}>();

/** Shortest bar, as a share of the busiest, so a quiet month still shows. */
const MIN_BAR_SHARE = 0.06;

const busiest = computed(() => props.months.indexOf(Math.max(...props.months)));
const hasMonths = computed(() => props.months.some((records) => records > 0));
const bars = computed(() => {
  const most = Math.max(1, ...props.months);
  return props.months.map((records, index) => ({
    label: MONTHS[index],
    height: `${Math.max(MIN_BAR_SHARE, records / most) * 100}%`,
    isBusiest: index === busiest.value,
  }));
});
</script>

<template>
  <dl class="results-stats grid grid-cols-[1.3fr_1fr_1fr] border-b border-border" aria-live="polite">
    <div class="px-4 py-2.5">
      <dt class="text-xs text-subtle">Records</dt>
      <dd class="mt-0.5 text-lg font-medium tabular-nums">
        <SkeletonBlock v-if="count === null" height="1.5rem" width="4rem" label="Counting records" />
        <template v-else>{{ compact(count) }}</template>
      </dd>
      <dd v-if="hasMonths" class="mt-1.5 flex h-4 items-end gap-0.5" aria-hidden="true">
        <span
          v-for="bar in bars"
          :key="bar.label"
          class="flex-1 rounded-[1px]"
          :class="bar.isBusiest ? 'bg-[var(--ramp-4)]' : 'bg-[var(--ramp-2)]'"
          :style="{ height: bar.height }"
        ></span>
      </dd>
    </div>
    <div class="border-l border-border px-3 py-2.5">
      <dt class="text-xs text-subtle">Species</dt>
      <dd class="mt-0.5 text-lg font-medium tabular-nums">
        <SkeletonBlock v-if="speciesTotal === null" height="1.5rem" width="3rem" label="Counting species" />
        <template v-else>{{ compact(speciesTotal) }}</template>
      </dd>
    </div>
    <div class="border-l border-border px-3 py-2.5">
      <dt class="text-xs text-subtle">Busiest</dt>
      <dd class="mt-0.5 text-lg font-medium">
        <SkeletonBlock v-if="count === null" height="1.5rem" width="3.5rem" label="Finding the busiest month" />
        <template v-else-if="hasMonths">{{ MONTH_NAMES[busiest] }}</template>
        <template v-else>–</template>
      </dd>
      <dd v-if="hasMonths" class="mt-1.5 text-xs text-muted tabular-nums">
        {{ compact(months[busiest] ?? 0) }} records
      </dd>
    </div>
  </dl>
</template>
