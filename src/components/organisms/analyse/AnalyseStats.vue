<script setup lang="ts">
/**
 * Analyse's stats strip: the step showing (Migration's month or Spread's year), its value with the change from the
 * step before, and the peak, all read from the bars the chart already holds, in the words of their measure.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import TrendTicker from '~/components/atoms/TrendTicker.vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { migrationReadout, spreadReadout, type ValueReadout } from '~/lib/analyse/effort';
import { changeFromPrevious, peakIndex } from '~/lib/analyse/stats';
import { MONTH_NAMES, MONTHS } from '~/lib/format';
import { $analyseGroup, $analyseMonth, $analyseView } from '~/stores/analyse';
import { $spreadRange, $spreadYear } from '~/stores/spread';

const view = useStore($analyseView);
const month = useStore($analyseMonth);
const year = useStore($spreadYear);
const range = useStore($spreadRange);
const group = useStore($analyseGroup);
const migration = useMigrationMeasure();
const spread = useSpreadMeasure();

const isMigration = computed(() => view.value === 'migration');
const groupName = computed(() => group.value?.name ?? 'group');

/** The chart's values, January or the first year first; empty while they load. */
const values = computed(() =>
  isMigration.value ? migration.values.value : (spread.spreadBars.value?.bars.map((bar) => bar.value) ?? []),
);
const stepIndex = computed(() => (isMigration.value ? month.value - 1 : year.value - range.value[0]));
const peak = computed(() => peakIndex(values.value));

/** A step's value in the words of its measure ("242K" over "records"). */
function readout(index: number): ValueReadout | null {
  const value = values.value[index];
  if (value === undefined) return null;
  if (isMigration.value) return migrationReadout(migration.months.value?.measure ?? 'none', groupName.value, value);
  const bar = spread.spreadBars.value!.bars[index]!;
  return spreadReadout(spread.measure.value, groupName.value, bar.value, bar.fresh);
}

const stepName = (index: number) => (isMigration.value ? MONTH_NAMES[index]! : String(range.value[0] + index));
const current = computed(() => readout(stepIndex.value));
const peakReadout = computed(() => readout(peak.value));
/** Only a plain count of records changes in a way worth a ticker; shares and new cells say their unit instead. */
const isCounting = computed(() => current.value?.unit === 'records');
/** The value's label for each measure that isn't a plain count of records; its unit goes under the value. */
const MEASURE_LABELS: Record<string, string> = {
  cells: 'Added',
  share: 'Share',
  group: 'Share',
  species: 'Share',
  rate: 'Rate',
  world: 'Rate',
};
const measure = computed(() => (isMigration.value ? migration.months.value?.measure : spread.measure.value));
const valueLabel = computed(() => MEASURE_LABELS[measure.value ?? ''] ?? 'Records');
const change = computed(() => changeFromPrevious(values.value, stepIndex.value, isMigration.value));
const previousName = computed(() => (isMigration.value ? MONTHS[(stepIndex.value + 11) % 12] : String(year.value - 1)));
const stepCount = computed(() => (isMigration.value ? 12 : range.value[1] - range.value[0] + 1));

const cells = computed((): StatCell[] => [
  { label: isMigration.value ? 'Month' : 'Year', value: stepName(stepIndex.value), loadingLabel: 'Finding the step' },
  { label: valueLabel.value, value: current.value?.amount ?? null, loadingLabel: 'Counting records' },
  {
    label: isMigration.value ? 'Peak month' : 'Peak year',
    value: peak.value === -1 ? null : stepName(peak.value),
    loadingLabel: 'Finding the peak',
  },
]);
</script>

<template>
  <StatsStrip :cells="cells">
    <template #extra-0>{{ stepIndex + 1 }} of {{ stepCount }}</template>
    <template v-if="current" #extra-1>
      <TrendTicker
        v-if="isCounting"
        :change="change"
        :period="`vs ${previousName}`"
        :before="isMigration ? 'the month before' : 'the year before'"
      />
      <template v-else>{{ current.unit }}</template>
    </template>
    <template v-if="peakReadout" #extra-2>{{ peakReadout.amount }} {{ peakReadout.unit }}</template>
  </StatsStrip>
</template>
