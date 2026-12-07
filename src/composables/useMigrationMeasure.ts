/**
 * Migration's month values in the words of the chosen measure, shared by its panel and the floating player's chart.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { formatFineShare, formatRate, formatShare } from '~/lib/analyse/effort';
import { monthValues } from '~/lib/analyse/months';
import { full } from '~/lib/format';
import { $analyseGroup, $analyseMonth } from '~/stores/analyse';
import { $migrationMonths } from '~/stores/migration';

/** Each month's value under the measure (records, a share or a rate), and how to say it. */
export function useMigrationMeasure() {
  const month = useStore($analyseMonth);
  const group = useStore($analyseGroup);
  const months = useStore($migrationMonths);
  const measure = computed(() => months.value?.measure ?? 'none');

  /** One value a month, January first; empty while the months load. */
  const values = computed(() =>
    months.value ? monthValues(months.value.measure, months.value.species, months.value.baseline) : [],
  );

  /** A value in the words of its measure ("12% of bird records"). */
  function valueText(value: number): string {
    if (measure.value === 'group') return `${formatShare(value)} of ${group.value?.name ?? 'group'} records`;
    if (measure.value === 'world') return `${formatRate(value)} per million records`;
    if (measure.value === 'species') return `${formatFineShare(value)} of its records`;
    return `${full(value)} record${value === 1 ? '' : 's'}`;
  }

  const monthValue = computed(() => values.value[month.value - 1]);
  /** The picked month's value in words; empty while the months load. */
  const currentText = computed(() => (monthValue.value === undefined ? '' : valueText(monthValue.value)));
  /** The chart's name for screen readers, by its measure. */
  const chartLabel = computed(() => (measure.value === 'none' ? 'Records by month' : 'Share of records by month'));

  return { months, values, valueText, monthValue, currentText, chartLabel };
}
