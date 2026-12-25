<script setup lang="ts">
/** The table's Areas tab: the drawn areas' figures side by side, how well recorded each is, and the species they share. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import StepBar from '~/components/atoms/StepBar.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import { useFilterLoads } from '~/composables/useFilterLoads';
import { useSettledLoad } from '~/composables/useSettledLoad';
import { countShared, equalDraw } from '~/lib/areas/compare';
import { loadAreaFigures, type AreaFigures } from '~/lib/areas/data';
import { areaKm2, type MapArea } from '~/lib/areas/model';
import { densityText, sizeText } from '~/lib/areas/words';
import { full, percent } from '~/lib/format';
import { countSteps, wellRecordedShare, type StepCount } from '~/lib/gis/coverage';
import { loadCoverage } from '~/lib/gis/loadCoverage';
import { hexesOf, levelFor } from '~/lib/gis/places';
import { amountText, joinNames } from '~/lib/gis/words';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { $areas, $drawn, $selectedItem, selectItem } from '~/stores/drawn';
import { $ratedGroup } from '~/stores/gis';
import { $areaFilters } from '~/stores/gis-selection';

defineProps<{ groupTitle: string }>();

const areas = useStore($areas);
const selectedItem = useStore($selectedItem);
const ratedGroup = useStore($ratedGroup);

const { loads, retry } = useFilterLoads(useStore($areaFilters), loadAreaFigures);
const failure = computed(() => loads.value.find(({ error }) => error)?.error);

/** Each area's hexagons by how well recorded they are; in the areas' order. */
const {
  value: ratings,
  error: ratingsError,
  retry: retryRatings,
} = useSettledLoad({
  input: () => ({ shapes: areas.value.map(({ shape }) => shape), group: ratedGroup.value }),
  load: ({ shapes, group }) =>
    Promise.all(
      shapes.map(async (shape) => {
        const { level, hexes } = hexesOf(shape, levelFor(shape));
        const coverage = await loadCoverage({ level, hexes, isSkippingSea: false, groups: [group] });
        return countSteps(coverage.hexes, coverage.groups[0]!.ratings);
      }),
    ),
});

/** Every area's species, once all are in. */
const lists = computed(() => {
  const found = loads.value.flatMap(({ data }) => (data ? [data.list] : []));
  return found.length === areas.value.length ? found : null;
});
const equal = computed(() => lists.value && equalDraw(lists.value));
const shared = computed(() => (lists.value && lists.value.length > 1 ? countShared(lists.value) : null));

/** What a row's cells are worked out from. */
interface Column {
  area: MapArea;
  figures: AreaFigures | null;
  counts: StepCount[] | undefined;
  equalSpecies: number | null | undefined;
}

const columns = computed((): Column[] =>
  areas.value.map((area, index) => ({
    area,
    figures: loads.value[index]?.data ?? null,
    counts: ratings.value?.[index],
    equalSpecies: equal.value?.species[index],
  })),
);
const hexagonsOf = (counts: readonly StepCount[]) => counts.reduce((total, { count }) => total + count, 0);

/** The rows; a cell is undefined while it loads. */
const rows: readonly { label: string; cell: (column: Column) => string | undefined }[] = [
  { label: 'Size', cell: ({ area }) => sizeText(areaKm2(area.shape)) },
  { label: 'Hexagons', cell: ({ counts }) => counts && full(hexagonsOf(counts)) },
  { label: 'Records', cell: ({ figures }) => (figures ? amountText(figures.records) : undefined) },
  {
    label: 'Records per km²',
    cell: ({ figures, area }) => (figures ? densityText(figures.records / areaKm2(area.shape)) : undefined),
  },
  { label: 'Species found', cell: ({ figures }) => (figures ? full(figures.species) : undefined) },
  {
    label: 'Species in equal numbers of records',
    cell: ({ equalSpecies }) => {
      if (!lists.value) return undefined;
      return equalSpecies === null || equalSpecies === undefined ? '–' : full(Math.round(equalSpecies));
    },
  },
  { label: 'Threatened species', cell: ({ figures }) => (figures ? full(figures.threatened) : undefined) },
];
const summaryOf = (counts: readonly StepCount[]) =>
  counts.map(({ step, count }) => `${SHORT_RECORDING_LABELS[step]} ${count}`).join(', ');
</script>

<template>
  <p v-if="!areas.length" class="p-4 text-xs text-subtle">Draw two areas to compare them here.</p>
  <div v-else class="min-h-0 flex-1 overflow-auto overscroll-contain">
    <InlineAlert
      v-if="failure || ratingsError"
      class="m-4"
      :kind="(failure ?? ratingsError)!"
      @retry="failure ? retry() : retryRatings()"
    >
      Some of the areas’ figures could not be loaded.
    </InlineAlert>
    <table class="area-table">
      <thead>
        <tr>
          <th scope="col" class="w-66 text-xs font-normal text-muted">Figure</th>
          <th v-for="({ area }, index) in columns" :key="index" scope="col" class="font-normal">
            <button
              type="button"
              class="area-name"
              :aria-pressed="area === selectedItem"
              @click="selectItem($drawn.get().indexOf(area))"
            >
              {{ area.name }}
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ label, cell } in rows" :key="label">
          <th scope="row" class="font-normal text-muted">{{ label }}</th>
          <td v-for="(column, index) in columns" :key="index">
            <template v-if="cell(column) !== undefined">{{ cell(column) }}</template>
            <SkeletonBlock v-else width="4rem" height="0.875rem" :label="`Loading ${label}`" />
          </td>
        </tr>
        <tr>
          <th scope="row" class="font-normal text-muted">{{ groupTitle }}: fairly well or better</th>
          <td v-for="({ counts }, index) in columns" :key="index">
            <template v-if="counts">{{ percent(wellRecordedShare(counts)) }}</template>
            <SkeletonBlock v-else width="4rem" height="0.875rem" label="Loading how well recorded" />
          </td>
        </tr>
      </tbody>
    </table>

    <section class="border-t border-border px-4 pt-3.5 pb-4">
      <h3 class="flex items-center justify-between font-sans text-sm font-medium">
        {{ groupTitle }}: how well recorded <DotTag>Experimental</DotTag>
      </h3>
      <div
        v-for="({ area, counts }, index) in columns"
        :key="index"
        class="mt-2.5 grid grid-cols-[9.375rem_1fr] items-center gap-3 text-[0.8125rem]"
      >
        <span class="truncate">{{ area.name }}</span>
        <StepBar v-if="counts" :counts="counts" :label="summaryOf(counts)" />
        <SkeletonBlock v-else height="0.75rem" label="Loading how well recorded" />
      </div>
    </section>

    <section v-if="areas.length > 1" class="border-t border-border px-4 pt-3.5 pb-4 text-sm">
      <h3 class="font-sans font-medium">Species in common</h3>
      <p v-if="shared !== null" class="mt-2.5">
        <span class="font-medium tabular-nums">{{ full(shared) }}</span> species are recorded in all of
        {{ joinNames(areas.map(({ name }) => name)) }}. A species missing from one list may just not have been recorded
        there.
      </p>
      <SkeletonBlock v-else-if="!failure" class="mt-2.5" label="Comparing species" />
      <p v-if="equal" class="mt-2.5 text-xs leading-relaxed text-subtle">
        Equal numbers of records compares the areas as if each had {{ amountText(equal.draw) }}, the smallest here.
      </p>
    </section>
    <p v-else class="border-t border-border p-4 text-xs text-subtle">Draw another area to compare it with this one.</p>
  </div>
</template>

<style scoped>
.area-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  text-align: left;
}
.area-table thead {
  background: var(--surface-2);
}
.area-table thead th {
  height: 2.25rem;
}
.area-table :is(th, td) {
  padding: 0.25rem 0.5rem;
}
.area-table :is(th, td):first-child {
  padding-left: 1rem;
}
.area-table tbody :is(th, td) {
  height: 2.75rem;
  border-top: 1px solid var(--border);
}
.area-name {
  max-width: 100%;
  height: 1.75rem;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.area-name:hover {
  color: var(--text);
}
.area-name[aria-pressed='true'] {
  color: var(--text);
  box-shadow: inset 0 -2px var(--accent);
}
</style>
