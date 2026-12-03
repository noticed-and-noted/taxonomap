/**
 * Spread's yearly bars in the words of the map's settings, shared by its panel and the floating player's chart.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { formatRate, formatShare } from '~/lib/analyse/effort';
import { full } from '~/lib/format';
import { $analyseGroup } from '~/stores/analyse';
import { $spreadBars, $spreadRange, $spreadYear } from '~/stores/spread';

/** The bars, what they measure, and how to say a value. */
export function useSpreadMeasure() {
  const year = useStore($spreadYear);
  const range = useStore($spreadRange);
  const group = useStore($analyseGroup);
  /** The bars and what they measure, matching the map's settings; null while they load. */
  const spreadBars = useStore($spreadBars);
  const measure = computed(() => spreadBars.value?.measure ?? 'cells');
  const current = computed(() => spreadBars.value?.bars[year.value - range.value[0]]);
  const groupRecords = computed(() => `${group.value?.name ?? 'group'} records`);

  /** What a bar's value says, in the words of its measure ("12% of bird records"). */
  function valueText(value: number): string {
    if (measure.value === 'share') return `${formatShare(value)} of ${groupRecords.value}`;
    if (measure.value === 'rate') return `${formatRate(value)} per million records`;
    if (measure.value === 'records') return `${full(value)} record${value === 1 ? '' : 's'}`;
    // Cells come from GBIF's tiles, whose counts are estimates, so their numbers say so.
    return `about ${full(value)} cell${value === 1 ? '' : 's'}`;
  }

  /** The key under the chart for the heat map's single colour, named for its measure. */
  const heatKey = computed(() => {
    if (measure.value === 'share') return `Share of ${groupRecords.value}`;
    return measure.value === 'rate' ? 'Per million records' : 'Records';
  });

  /** The picked year in short: its new cells by first record, else its value; empty while the bars load. */
  const currentText = computed(() => {
    if (!current.value) return '';
    const { fresh } = current.value;
    if (measure.value === 'cells') return `About ${full(fresh)} new cell${fresh === 1 ? '' : 's'}`;
    return valueText(current.value.value);
  });

  return { spreadBars, measure, current, valueText, heatKey, currentText };
}
