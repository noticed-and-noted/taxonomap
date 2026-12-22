<script setup lang="ts">
/**
 * Analyse's country table, under Migration and Spread alike: every country with records of the species, over all
 * years whatever Analyse's range, with its first year and its records, sortable by each, each country marked where
 * GRIIS lists the species as introduced or invasive there. Picking a country moves the map to its records there.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { useScrollFade } from '~/composables/useScrollFade';
import { loadCountryRecords, type CountryRecords } from '~/lib/analyse/spread';
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';
import { compact, countryName, full } from '~/lib/format';
import { introducedRange, type IntroducedRange } from '~/lib/species/introduced';
import { $analyseTaxon } from '~/stores/analyse';
import { flyToRecords } from '~/stores/fly-to-taxa';
import { $analyseFilter } from '~/stores/map-filter';
import { $analysePanelOpen } from '~/stores/mode';

type SortKey = 'name' | 'firstYear' | 'count';

/** GBIF's code for records with no known country: there's nowhere on the map to take it. */
const UNKNOWN_COUNTRY = 'ZZ';

/** Countries listed before "Load all". */
const SHORT_LIST = 12;

const COLUMNS: { key: SortKey; label: string; align: 'left' | 'right' }[] = [
  { key: 'name', label: 'Country', align: 'left' },
  { key: 'firstYear', label: 'First record', align: 'right' },
  { key: 'count', label: 'Records', align: 'right' },
];

const analyseFilter = useStore($analyseFilter);
/** The species' records under the kept filters, in every year: the table ignores Analyse's range. */
const allYears = computed(() => {
  if (!analyseFilter.value) return null;
  const { year: _years, ...rest } = analyseFilter.value;
  return rest;
});

const records = ref<CountryRecords[]>([]);
const range = ref<IntroducedRange | null>(null);

type Status = 'invasive' | 'introduced' | undefined;

/** The key's entries, in the order shown. */
const STATUSES = [
  { status: 'introduced', label: 'Introduced' },
  { status: 'invasive', label: 'Invasive' },
] as const;

/** The status the table is narrowed to by the key, or null for every country. */
const statusFilter = ref<Exclude<Status, undefined> | null>(null);
const isShowingAll = ref(false);
const scroller = ref<HTMLElement>();
// Only the bottom fades: the header stays put at the top, and a fade there would cover it.
const { fadeBottom, update: updateFades } = useScrollFade(scroller);
const sortKey = ref<SortKey>('firstYear');
const isDescending = ref(false);
const { loading, error, run } = useLatestLoad();

watch(
  // Every year counts here, so Analyse's range doesn't reload the list.
  () => JSON.stringify(allYears.value),
  () =>
    void run(async (signal) => {
      records.value = [];
      if (!allYears.value) return;
      const found = await loadCountryRecords(allYears.value, signal);
      if (!signal.aborted) records.value = found;
    }),
  { immediate: true },
);

const taxon = useStore($analyseTaxon);
watch(
  taxon,
  async (key) => {
    range.value = null;
    statusFilter.value = null;
    if (key === null) return;
    // Without the table the list still works, just unmarked.
    const found = await introducedRange(key).catch(() => null);
    if (key === taxon.value) range.value = found;
  },
  { immediate: true },
);

/** How GRIIS lists the species in a country, if it does. */
function statusIn(code: string): Status {
  const upper = code.toUpperCase();
  if (range.value?.invasive.includes(upper)) return 'invasive';
  if (range.value?.introduced.includes(upper)) return 'introduced';
  return undefined;
}

/** The key's entries for the statuses some country in the table has, so it only explains marks that show. */
const keyEntries = computed(() =>
  STATUSES.filter((entry) => records.value.some((row) => statusIn(row.code) === entry.status)),
);

/** Narrows the table to one status, or back to every country when it already is. */
function toggleStatus(status: Exclude<Status, undefined>) {
  statusFilter.value = statusFilter.value === status ? null : status;
}

const countries = computed(() => {
  const rows = records.value.map((row) => ({ ...row, name: countryName(row.code), status: statusIn(row.code) }));
  const direction = isDescending.value ? -1 : 1;
  const byName = (left: (typeof rows)[number], right: (typeof rows)[number]) => left.name.localeCompare(right.name);
  // Countries with no dated record sort after the rest either way.
  const yearOf = (row: (typeof rows)[number]) => row.firstYear ?? (isDescending.value ? -Infinity : Infinity);
  const compare: Record<SortKey, (left: (typeof rows)[number], right: (typeof rows)[number]) => number> = {
    name: (left, right) => direction * byName(left, right),
    firstYear: (left, right) => direction * (yearOf(left) - yearOf(right)) || byName(left, right),
    count: (left, right) => direction * (left.count - right.count) || byName(left, right),
  };
  return rows.sort(compare[sortKey.value]);
});
const filtered = computed(() =>
  statusFilter.value ? countries.value.filter((row) => row.status === statusFilter.value) : countries.value,
);
const shown = computed(() => (isShowingAll.value ? filtered.value : filtered.value.slice(0, SHORT_LIST)));
watch(shown, () => nextTick(updateFades));

/** Sorts by a column, or turns the order round when it already is; records start with the most. */
function sortBy(key: SortKey) {
  if (sortKey.value === key) isDescending.value = !isDescending.value;
  else {
    sortKey.value = key;
    isDescending.value = key === 'count';
  }
}
const ariaSort = (key: SortKey) =>
  sortKey.value === key ? (isDescending.value ? 'descending' : 'ascending') : ('none' as const);
const sortIcon = (key: SortKey) => (sortKey.value === key ? (isDescending.value ? 'sort-desc' : 'sort-asc') : 'sort');

/** Moves the map to the species' records in a country; on phones the sheet goes so the map shows. */
function showCountry(code: string) {
  if (allYears.value) void flyToRecords({ ...allYears.value, country: code });
  if (!window.matchMedia(SIDE_PANEL_QUERY).matches) $analysePanelOpen.set(false);
}
</script>

<template>
  <!-- Takes the panel's spare height, but never less than a few rows, so open settings can't squash it. -->
  <section class="flex min-h-60 grow basis-0 flex-col gap-2">
    <p v-if="error && !countries.length" class="text-xs text-muted">Countries are unavailable right now.</p>
    <SkeletonBlock v-else-if="loading && !countries.length" height="6rem" label="Loading countries" />
    <p v-else-if="!countries.length" class="text-xs text-muted">No records in any country.</p>
    <template v-else>
      <!-- Shape as well as colour tells the two apart: introduced is a ring, invasive a filled dot. Each entry narrows the table to it. -->
      <div v-if="keyEntries.length" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
        <button
          v-for="entry in keyEntries"
          :key="entry.status"
          type="button"
          class="key-link flex items-center gap-1.5"
          :aria-pressed="statusFilter === entry.status"
          @click="toggleStatus(entry.status)"
        >
          <span class="mark" :class="entry.status" aria-hidden="true" /><span class="label">{{ entry.label }}</span>
        </button>
        <span>From <a href="https://griis.org" target="_blank" rel="noopener">GRIIS</a></span>
      </div>
      <!-- Scrolls on its own, under a header that stays put, so a long list doesn't push the panel on. -->
      <div
        ref="scroller"
        class="fade-list min-h-0 grow basis-0 overflow-y-auto overscroll-contain"
        :class="{ 'fade-bottom': fadeBottom }"
        @scroll.passive="updateFades"
      >
        <table class="w-full table-fixed text-sm" aria-label="First record in each country">
          <colgroup>
            <col />
            <col class="w-24" />
            <col class="w-20" />
          </colgroup>
          <thead class="sticky top-0 z-[1] bg-surface text-xs text-subtle">
            <tr>
              <th
                v-for="column in COLUMNS"
                :key="column.key"
                class="header-cell py-1.5 font-normal"
                :class="column.align === 'left' ? 'text-left' : 'text-right'"
                :aria-sort="ariaSort(column.key)"
              >
                <button
                  type="button"
                  class="sort inline-flex items-center"
                  :class="{ on: sortKey === column.key }"
                  @click="sortBy(column.key)"
                >
                  {{ column.label }}<UiIcon :name="sortIcon(column.key)" class="ml-0.5" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="country in shown" :key="country.code" class="border-b border-border">
              <td class="py-1.5">
                <span v-if="country.code.toUpperCase() === UNKNOWN_COUNTRY" class="block truncate">{{
                  country.name
                }}</span>
                <button
                  v-else
                  type="button"
                  class="country flex w-full min-w-0 items-center text-left"
                  :aria-label="`Show ${country.name} on the map${country.status ? `, ${country.status} there` : ''}`"
                  @click="showCountry(country.code)"
                >
                  <span class="truncate">{{ country.name }}</span>
                  <span v-if="country.status" class="mark ml-1.5 shrink-0" :class="country.status" aria-hidden="true" />
                </button>
              </td>
              <td class="py-1.5 text-right text-[0.8125rem] tabular-nums">{{ country.firstYear ?? '—' }}</td>
              <td class="py-1.5 text-right text-[0.8125rem] tabular-nums" :title="full(country.count)">
                {{ compact(country.count) }}
              </td>
            </tr>
          </tbody>
        </table>
        <button
          v-if="!isShowingAll && filtered.length > SHORT_LIST"
          type="button"
          class="load-all mt-2 w-full rounded-sm border border-border py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text"
          @click="isShowingAll = true"
        >
          Load all {{ filtered.length }}
        </button>
      </div>
      <!-- Outside the scroller, so it shows however far the list is scrolled. "Pick" reads for a tap or a click. -->
      <p class="text-xs text-subtle">Counts cover all years. Pick a country to see its records on the map.</p>
    </template>
  </section>
</template>

<style scoped>
/* A sticky header's row border scrolls away with the rows, so each heading draws its own line. */
.header-cell {
  box-shadow: inset 0 -1px 0 var(--border);
}
.sort {
  color: inherit;
}
.sort:hover,
.sort.on {
  color: var(--text);
}
.country:hover {
  color: var(--accent);
}
/* Underlined on hover only, and on the label alone, so the marks stay as drawn. */
.key-link {
  transition: color var(--dur-fast) var(--ease);
}
.key-link:hover {
  color: var(--accent);
}
.key-link:hover .label {
  text-decoration: underline;
  text-underline-offset: 2px;
}
/* On, the label takes the accent and a heavier weight, so the state isn't colour alone. */
.key-link[aria-pressed='true'] {
  color: var(--accent);
  font-weight: 500;
}
.mark {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
}
.mark.introduced {
  border: 1.5px solid var(--range-introduced);
}
.mark.invasive {
  background: var(--range-invasive);
}
/* Only the button grows for touch: the rows stay compact, as the species tables' do. */
@media (pointer: coarse) {
  .load-all,
  .key-link {
    min-height: 2.75rem;
  }
}
</style>
