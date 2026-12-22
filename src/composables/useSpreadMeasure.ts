/**
 * Spread's yearly bars in the words of the map's settings, shared by its panel and the floating player's chart.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { spreadValueText } from '~/lib/analyse/effort';
import { full, pluralise } from '~/lib/format';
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
  /** The species' group as it reads before "records" ("bird"). */
  const groupName = computed(() => group.value?.name ?? 'group');

  /** What a bar's value says, in the words of its measure ("12% of bird records"). */
  const valueText = (value: number) => spreadValueText(measure.value, groupName.value, value);

  /** The key under the chart for the heat map's single colour, named for its measure. */
  const heatKey = computed(() => {
    if (measure.value === 'share') return `Share of ${groupName.value} records`;
    return measure.value === 'rate' ? 'Per million records' : 'Records';
  });

  /** The picked year in short: its new cells by first record, else its value; empty while the bars load. */
  const currentText = computed(() => {
    if (!current.value) return '';
    const { fresh } = current.value;
    if (measure.value === 'cells') return `About ${full(fresh)} new ${pluralise(fresh, 'cell')}`;
    return valueText(current.value.value);
  });

  return { spreadBars, measure, current, valueText, heatKey, currentText };
}
