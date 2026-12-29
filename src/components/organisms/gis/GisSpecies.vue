<script setup lang="ts">
/**
 * The selection's species: everything found, not recorded since a year, new since it, or threatened, with a search over
 * them. In the table each row also has its records in the compared year against a usual one.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, useTemplateRef, watch } from 'vue';
import FilterChip from '~/components/atoms/FilterChip.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import SpeciesRows from '~/components/organisms/cell/SpeciesRows.vue';
import { useCellNameSearch } from '~/composables/useCellNameSearch';
import { useRowDetails } from '~/composables/useRowDetails';
import { useRowsInView } from '~/composables/useRowsInView';
import { useSpeciesYears } from '~/composables/useSpeciesYears';
import type { SpeciesLists } from '~/composables/useSpeciesLists';
import { normalise } from '~/lib/data/name-index';
import { full } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { MOST_LISTED_SPECIES } from '~/lib/gis/figures';
import { MOST_RECORDED_LISTED, type SpeciesList } from '~/lib/gis/speciesLists';
import { changeText } from '~/lib/gis/words';
import { SINCE_YEAR } from '~/lib/gis/years';
import { namedRows, type SpeciesRow } from '~/lib/species/groups';
import { $comparedYear, $speciesList } from '~/stores/gis';

const props = defineProps<{ filter: OccurrenceFilter | null; species: SpeciesLists; isTable?: boolean }>();

const LISTS: readonly { list: SpeciesList; label: string; lead: string; unit: string }[] = [
  { list: 'found', label: 'Found', lead: 'Most recorded first', unit: 'records' },
  {
    list: 'gone',
    label: `Not since ${SINCE_YEAR}`,
    lead: `Recorded before ${SINCE_YEAR}, and not since`,
    unit: `before ${SINCE_YEAR}`,
  },
  {
    list: 'new',
    label: `New since ${SINCE_YEAR}`,
    lead: `First recorded in ${SINCE_YEAR} or later`,
    unit: `since ${SINCE_YEAR}`,
  },
  { list: 'threatened', label: 'Threatened', lead: 'Vulnerable or worse on the Red List', unit: 'records' },
];
/** Rows added at a time, as a list can hold thousands. */
const PAGE_ROWS = 40;
/** How near the end of the list scrolling adds more, in pixels. */
const NEAR_END = 400;

const list = useStore($speciesList);
const year = useStore($comparedYear);
const current = computed(() => LISTS.find((option) => option.list === list.value)!);
const load = computed(() => props.species.lists.get(list.value)!);
const isTooLarge = computed(() => props.species.isTooLarge.value);
const lead = computed(() =>
  isTooLarge.value ? `The ${full(MOST_RECORDED_LISTED)} most recorded, of too many to list` : current.value.lead,
);

const query = ref('');
const rows = ref<SpeciesRow[] | null>(null);
watch(
  () => load.value.value.value,
  async (listed) => {
    rows.value = null;
    if (!listed) return;
    const named = await namedRows(listed);
    // Another list may have come while the names loaded.
    if (listed === load.value.value.value) rows.value = named;
  },
  { immediate: true },
);

const nameSearch = useCellNameSearch({ query, species: () => rows.value ?? [] });
const matching = computed(() => {
  const needle = normalise(query.value);
  const all = rows.value ?? [];
  if (!needle) return all;
  const { matchedKeys } = nameSearch;
  return all.filter(
    ({ key, commonName, scientificName }) =>
      matchedKeys.value.has(key) || normalise(`${commonName ?? ''} ${scientificName}`).includes(needle),
  );
});

const shownCount = ref(PAGE_ROWS);
const scroller = useTemplateRef<HTMLElement>('scroller');
const shown = computed(() => matching.value.slice(0, shownCount.value));
watch([query, list, () => load.value.value.value], () => {
  shownCount.value = PAGE_ROWS;
  scroller.value?.scrollTo({ top: 0 });
});

function onScroll() {
  const { scrollTop, clientHeight, scrollHeight } = scroller.value!;
  const isNearEnd = scrollTop + clientHeight > scrollHeight - NEAR_END;
  if (isNearEnd && shownCount.value < matching.value.length) shownCount.value += PAGE_ROWS;
}

const listed = useTemplateRef<InstanceType<typeof SpeciesRows>>('listed');
const inView = useRowsInView(
  () => shown.value,
  () => listed.value?.$el as HTMLElement | undefined,
);
const details = useRowDetails({
  rows: () => shown.value,
  dataset: () => load.value.value.value,
  inView,
  needAllNames: () => false,
});
const { figureOf } = useSpeciesYears({
  filter: () => (props.isTable ? props.filter : null),
  year: () => year.value,
  keys: () => [...inView.value],
});

const COLOURS = { up: 'text-gain', down: 'text-danger', none: 'text-subtle' } as const;

/** A row's year against usual, in words; dashes until it loads. */
function yearCells({ key }: SpeciesRow) {
  const figure = figureOf(key);
  if (!figure) return { value: '…', usual: '…', change: '…', spoken: 'Loading', colour: 'text-subtle' };
  const { text, spoken, direction } = changeText(figure);
  const usual = full(Math.round(figure.usual));
  return { value: full(figure.value), usual, change: text, spoken, colour: COLOURS[direction] };
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="px-4">
      <SearchInput
        v-model="query"
        strip
        placeholder="Search these species"
        aria-label="Search these species"
        :loading="Boolean(query.trim()) && nameSearch.loading.value"
      />
    </div>
    <div class="flex flex-wrap gap-1 border-b border-border px-3 py-2.5" role="group" aria-label="Which species">
      <FilterChip
        v-for="option in LISTS"
        :key="option.list"
        :is-on="option.list === list"
        @click="$speciesList.set(option.list)"
      >
        {{ option.label }}
      </FilterChip>
    </div>

    <InlineAlert v-if="load.error.value" class="m-4" :kind="load.error.value" @retry="load.retry">
      These species could not be listed.
    </InlineAlert>
    <p v-else-if="isTooLarge && list !== 'found'" class="px-4 py-3 text-xs leading-relaxed text-subtle">
      There are more than {{ full(MOST_LISTED_SPECIES) }} species here, too many to go through. Zoom in, pick a few
      hexagons or draw an area.
    </p>
    <ListSkeleton v-else-if="!rows" class="px-1.5 pt-2" :rows="6" label="Loading species" />
    <div
      v-else
      ref="scroller"
      class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2"
      @scroll.passive="onScroll"
    >
      <div v-if="isTable" class="columns head" aria-hidden="true">
        <span>Species</span><span>Records</span><span>{{ year }}</span
        ><span>Usual</span><span>Change</span>
      </div>
      <p class="px-4 pt-2.5 pb-1 text-xs text-subtle">{{ lead }}</p>
      <p v-if="!shown.length" class="px-4 py-2.5 text-xs text-subtle">No species match.</p>
      <SpeciesRows v-else ref="listed" class="px-1.5" :rows="shown" :details="details" :label="current.label">
        <template #detail="{ row }">
          <span v-if="isTable" class="figures">
            <span>{{ full(row.records) }}</span>
            <span>{{ yearCells(row).value }}</span>
            <span class="text-muted">{{ yearCells(row).usual }}</span>
            <span :class="yearCells(row).colour" :aria-label="yearCells(row).spoken">{{ yearCells(row).change }}</span>
          </span>
          <span v-else class="shrink-0 text-right tabular-nums">
            <span class="block text-[0.8125rem] leading-4">{{ full(row.records) }}</span>
            <span class="block text-xs leading-4 text-subtle">{{ current.unit }}</span>
          </span>
        </template>
      </SpeciesRows>
    </div>
  </div>
</template>

<style scoped>
.columns,
.figures {
  display: grid;
  flex: none;
  text-align: right;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}
.columns {
  grid-template-columns: minmax(0, 1fr) 5.375rem 4.625rem 4.625rem 5.25rem;
}
.figures {
  grid-template-columns: 5.375rem 4.625rem 4.625rem 5.25rem;
}
.head {
  position: sticky;
  top: 0;
  z-index: 1;
  align-items: center;
  min-height: 2.25rem;
  padding: 0 1rem;
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.75rem;
}
.head > :first-child {
  text-align: left;
}
</style>
