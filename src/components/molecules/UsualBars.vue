<script setup lang="ts">
/** Bars for the months of a year, each with a line at its usual height. */
import { computed } from 'vue';
import { full, MONTH_NAMES } from '~/lib/format';
import type { AgainstUsual } from '~/lib/gis/figures';

const props = defineProps<{ months: readonly AgainstUsual[] }>();

const PERCENT = 100;
const most = computed(() => Math.max(1, ...props.months.flatMap(({ value, usual }) => [value, usual])));
const heightOf = (value: number) => `${(value / most.value) * PERCENT}%`;
</script>

<template>
  <ol class="flex gap-[3px]">
    <li
      v-for="({ value, usual }, month) in months"
      :key="month"
      class="flex min-w-0 flex-1 flex-col gap-1 text-center text-[0.6875rem] leading-4 text-subtle"
      :title="`${MONTH_NAMES[month]}: ${full(value)} records, usually ${full(Math.round(usual))}`"
    >
      <span class="relative block h-21" aria-hidden="true">
        <span
          class="absolute inset-x-0 bottom-0 rounded-t-sm bg-(--ramp-4)"
          :style="{ height: heightOf(value) }"
        ></span>
        <span class="absolute -inset-x-px h-0.5 bg-text" :style="{ bottom: heightOf(usual) }"></span>
      </span>
      <span aria-hidden="true">{{ MONTH_NAMES[month]![0] }}</span>
      <span class="sr-only"
        >{{ MONTH_NAMES[month] }}: {{ full(value) }} records, usually {{ full(Math.round(usual)) }}</span
      >
    </li>
  </ol>
</template>
