<script setup lang="ts">
/** The panel's Years tab: a year against the five before it, records in each year, and in each month against usual. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import CompareTable from '~/components/molecules/CompareTable.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import UsualBars from '~/components/molecules/UsualBars.vue';
import YearBars from '~/components/molecules/YearBars.vue';
import { useSettledLoad } from '~/composables/useSettledLoad';
import type { OccurrenceFilter, UiErrorKind } from '~/lib/gbif';
import { loadNewSpecies, type SelectionTotals, type YearComparison } from '~/lib/gis/figures';
import { chartYears, FIRST_CHART_YEAR, FIRST_COMPARED_YEAR, lastWholeYear } from '~/lib/gis/years';
import { $comparedYear } from '~/stores/gis';

const props = defineProps<{
  filter: OccurrenceFilter | null;
  totals: SelectionTotals | undefined;
  /** More species than can be gone through to tell which are new. */
  isTooLarge: boolean;
  comparison: YearComparison | undefined;
  comparisonError: UiErrorKind | null;
}>();
const emit = defineEmits<{ retry: [] }>();

const RANGE = [FIRST_COMPARED_YEAR, lastWholeYear()] as const;
const thisYear = lastWholeYear() + 1;

const storedYear = useStore($comparedYear);
const year = computed({ get: () => storedYear.value, set: (value: number) => $comparedYear.set(value) });

const { value: newSpecies, error: newSpeciesError } = useSettledLoad({
  input: () => (props.filter && props.totals && !props.isTooLarge ? { filter: props.filter, year: year.value } : null),
  load: (wanted, signal) => loadNewSpecies(wanted.filter, wanted.year, signal),
});

const rows = computed(() => {
  const compared = [
    { label: 'Records', figure: props.comparison?.records },
    { label: 'Species recorded', figure: props.comparison?.species },
  ];
  const canCount = !props.isTooLarge && !newSpeciesError.value;
  return canCount ? [...compared, { label: 'New here', figure: newSpecies.value }] : compared;
});
const bars = computed(() => chartYears().map((each) => ({ year: each, records: props.totals?.years.get(each) ?? 0 })));
</script>

<template>
  <section class="border-b border-border pt-2 pb-4">
    <h3 class="gis-heading">
      {{ year }} against usual
      <span class="flex">
        <QuietIconButton icon="chevron-left" label="Earlier year" :disabled="year <= RANGE[0]" @click="year--" />
        <QuietIconButton icon="chevron-right" label="Later year" :disabled="year >= RANGE[1]" @click="year++" />
      </span>
    </h3>
    <InlineAlert v-if="comparisonError" class="mx-4" :kind="comparisonError" @retry="emit('retry')">
      The years could not be compared.
    </InlineAlert>
    <div v-else class="px-4"><CompareTable :year="year" :rows="rows" /></div>
  </section>

  <section class="border-b border-border pt-3.5 pb-4">
    <h3 class="gis-heading">
      Records by year <span class="text-xs font-normal text-subtle">{{ FIRST_CHART_YEAR }} to now</span>
    </h3>
    <div class="px-4">
      <YearBars v-if="totals" v-model="year" :years="bars" :range="RANGE" />
      <SkeletonBlock v-else height="5.625rem" label="Counting records by year" />
      <p class="mt-2.5 text-xs leading-relaxed text-subtle">
        {{ thisYear }} is still being added to, so it isn’t compared.
      </p>
    </div>
  </section>

  <section class="pt-3.5 pb-4">
    <h3 class="gis-heading">
      Records by month, {{ year }}
      <span class="flex items-center gap-1.5 text-xs font-normal text-subtle">
        <span class="w-3.5 border-t-2 border-text" aria-hidden="true"></span>Usual
      </span>
    </h3>
    <div class="px-4">
      <UsualBars v-if="comparison" :months="comparison.months" />
      <SkeletonBlock v-else-if="!comparisonError" height="6.5rem" label="Counting records by month" />
      <p class="mt-2.5 text-xs leading-relaxed text-subtle">
        This shows how much recording was done, not how much wildlife there was.
      </p>
    </div>
  </section>
</template>
