<script setup lang="ts">
/** An area's records in each month of the year: a bar for each, and the same figures as a table. */
import { computed } from 'vue';
import ChartFrame from '~/components/molecules/ChartFrame.vue';
import { compact, MONTH_NAMES, MONTHS } from '~/lib/format';

const { months } = defineProps<{
  /** Records in each month, January first. */
  months: readonly number[];
}>();

/** The shortest bar, so a month with few records still shows one. */
const MIN_BAR_PERCENT = 2;
const PERCENT = 100;

const peak = computed(() => Math.max(...months));
const peakName = computed(() => MONTH_NAMES[months.indexOf(peak.value)]!);
const barHeight = (count: number) => (count ? `${Math.max(MIN_BAR_PERCENT, (count / peak.value) * PERCENT)}%` : '0');
</script>

<template>
  <ChartFrame title="Records by month" :caption="peak ? `peak ${peakName}` : undefined">
    <p v-if="!peak" class="text-xs text-subtle">None of these records has a month.</p>
    <div v-else role="img" :aria-label="`Records by month, most in ${peakName}`">
      <div class="flex h-20 items-end gap-1 border-b border-border">
        <span
          v-for="(count, index) in months"
          :key="index"
          class="flex-1 rounded-t-sm bg-(--ramp-4)"
          :style="{ height: barHeight(count) }"
          :title="`${MONTH_NAMES[index]}: ${compact(count)} records`"
        ></span>
      </div>
      <div class="mt-1 flex gap-1 text-center text-[0.6875rem] text-subtle">
        <span v-for="month in MONTHS" :key="month" class="flex-1">{{ month[0] }}</span>
      </div>
    </div>
    <template v-if="peak" #table>
      <table>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Records</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(count, index) in months" :key="index">
            <td>{{ MONTH_NAMES[index] }}</td>
            <td>{{ compact(count) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </ChartFrame>
</template>
