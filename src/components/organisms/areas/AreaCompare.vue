<script setup lang="ts">
/**
 * The areas side by side: a table of their figures, a column each, then which species the selected one shares with
 * another. Species counts rise with recording effort, so the table's last row evens that out by comparing them over
 * the same number of records.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import EmptyState from '~/components/molecules/EmptyState.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import type { FilterLoad } from '~/composables/useFilterLoads';
import { useFilterLoads } from '~/composables/useFilterLoads';
import { equalDraw } from '~/lib/areas/compare';
import { recordDensity } from '~/lib/areas/csv';
import { loadAreaSpecies, type AreaSummary } from '~/lib/areas/data';
import { measureShape } from '~/lib/areas/model';
import { densityText, sizeText } from '~/lib/areas/words';
import { compact, full } from '~/lib/format';
import { $areaFilters } from '~/stores/area-filter';
import { $areas, $selectedAreaIndex } from '~/stores/areas';
import AreaExport from './AreaExport.vue';
import AreaOverlap from './AreaOverlap.vue';

const props = defineProps<{
  /** Each area's summary, in the areas' order. */
  summaries: readonly FilterLoad<AreaSummary>[];
}>();

const areas = useStore($areas);
const filters = useStore($areaFilters);
const selectedIndex = useStore($selectedAreaIndex);
const isComparable = computed(() => areas.value.length > 1);
const { loads, retry } = useFilterLoads(
  computed(() => (isComparable.value ? filters.value : [])),
  loadAreaSpecies,
);
const failure = computed(() => loads.value.find((load) => load.error)?.error ?? null);
const species = computed(() => loads.value.map((load) => load.data));
const isLoaded = computed(() => species.value.every((list) => list !== null));
const equal = computed(() => (isLoaded.value ? equalDraw(species.value.filter((list) => list !== null)) : null));

/** What a cell shows until its figure is in, or when there is none. */
const NO_FIGURE = '–';

interface FigureRow {
  label: string;
  cells: string[];
}

/** One figure of every area's summary. */
function summaryRow(label: string, text: (summary: AreaSummary, km2: number) => string): FigureRow {
  const cells = props.summaries.map(({ data }, index) => {
    const area = areas.value[index];
    return data && area ? text(data, measureShape(area.shape).km2) : NO_FIGURE;
  });
  return { label, cells };
}

const rows = computed((): FigureRow[] => [
  { label: 'Size', cells: areas.value.map((area) => sizeText(measureShape(area.shape).km2)) },
  summaryRow('Records', ({ records }) => compact(records)),
  summaryRow('Record density', ({ records }, km2) => densityText(recordDensity(records, km2))),
  summaryRow('Species', (summary) => full(summary.species)),
  summaryRow('Threatened species', ({ threatened }) => full(threatened)),
]);
const equalCells = computed(() =>
  areas.value.map((_area, index) => {
    const expected = equal.value?.species[index];
    return expected == null ? NO_FIGURE : full(Math.round(expected));
  }),
);
</script>

<template>
  <EmptyState
    v-if="!isComparable"
    class="m-4"
    icon="polygon"
    title="Add a second area to compare"
    detail="You’ll see their figures side by side and the species they share."
  />
  <div v-else class="flex flex-col gap-5 p-4">
    <!-- Focusable, as five areas are wider than the panel and the keyboard must be able to scroll them. -->
    <div class="figures" tabindex="0" role="region" aria-label="Areas side by side">
      <table>
        <thead>
          <tr>
            <th scope="col"><span class="sr-only">Figure</span></th>
            <th
              v-for="(area, index) in areas"
              :key="index"
              scope="col"
              :class="{ 'is-selected': index === selectedIndex }"
            >
              {{ area.name }}<span v-if="index === selectedIndex" class="sr-only"> (selected)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.label">
            <th scope="row">{{ row.label }}</th>
            <td v-for="(cell, index) in row.cells" :key="index">{{ cell }}</td>
          </tr>
          <tr>
            <th scope="row">Species in {{ equal ? `${compact(equal.draw)} records` : 'equal records' }}</th>
            <td v-for="(cell, index) in equalCells" :key="index">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="-mt-3 flex items-start gap-1 text-xs leading-relaxed text-subtle">
      <p v-if="isLoaded && !equal">
        These areas can’t be compared in equal records: fewer than two have any, or one has too many species to load.
      </p>
      <p v-else>
        More records find more species, so compare the last row: the species expected in the same number of records from
        each area.
      </p>
      <InfoTip label="How it is worked out" align-end>
        The species expected in a random draw as large as the least recorded area’s records (rarefaction). It evens out
        how many records there are, not who recorded them or what they looked for, so read it as a guide.
      </InfoTip>
    </div>

    <InlineAlert v-if="failure" :kind="failure" @retry="retry">The species could not be compared.</InlineAlert>
    <AreaOverlap v-else :lists="species" />
    <AreaExport :summaries="summaries" :equal="equal" />
  </div>
</template>

<style scoped>
.figures {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}

th,
td {
  padding: 0.4375rem 0.625rem;
  border-bottom: 1px solid var(--border);
  text-align: right;
  white-space: nowrap;
}

tbody tr:last-child > * {
  border-bottom: 0;
}

thead th {
  max-width: 8rem;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
}

thead th.is-selected {
  box-shadow: inset 0 -2px 0 var(--accent);
}

/* The labels stay put as the areas scroll. */
tr > :first-child {
  position: sticky;
  left: 0;
  background: var(--surface);
  color: var(--text-muted);
  font-weight: 400;
  text-align: left;
}
</style>
