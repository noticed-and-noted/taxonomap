<script setup lang="ts">
/** The table's Hexagons tab: the selection's, the view's or the world's hexagons, with their ratings, records and land. */
import { useStore } from '@nanostores/vue';
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue';
import FilterChip from '~/components/atoms/FilterChip.vue';
import StepSquare from '~/components/atoms/StepSquare.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import { useFixedRows } from '~/composables/useFixedRows';
import { useSettledLoad } from '~/composables/useSettledLoad';
import { tableGroups } from '~/lib/gis/layers';
import { loadCoverage } from '~/lib/gis/loadCoverage';
import { placeName } from '~/lib/gis/naming';
import type { CountedHexes } from '~/lib/gis/places';
import { hexRows, sortHexRows, type HexColumn, type HexRow, type HexSort } from '~/lib/gis/table';
import { amountText, hexagonsText } from '~/lib/gis/words';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { centreOf, hexesIn, hexesOfLevel, type GridHex } from '~/lib/richness/hexGrid';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { $pickedHexes, pickHex } from '~/stores/drawn';
import { $mapView } from '~/stores/explorer';
import { $gisView, $hoveredHex, $layers, $towns } from '~/stores/gis';
import { $countedHexes, $selection } from '~/stores/gis-selection';
import { $flyTo } from '~/stores/map-messages';

type Scope = 'selected' | 'view' | 'everywhere';

const ROW_HEIGHT = 36;
/** The size of hexagon listed for the whole world: finer ones would be a large download. */
const WORLD_LEVEL: HexLevel = 3;
/** How long the view must hold still, in ms, before its hexagons load. */
const VIEW_SETTLE = 700;

const layers = useStore($layers);
const view = useStore($gisView);
const towns = useStore($towns);
const picked = useStore($pickedHexes);
const selection = useStore($selection);
const counted = useStore($countedHexes);

/** The selection's hexagons as they were before any were picked from this table, so its rows stay put. */
const selected = shallowRef<(Pick<CountedHexes, 'level'> & { hexes: readonly GridHex[] }) | null>(null);
let isPickingHere = false;
watch(
  counted,
  (now) => {
    if (isPickingHere) return;
    selected.value = selection.value.kind === 'view' ? null : now;
  },
  { immediate: true, flush: 'sync' },
);

const chosenScope = ref<Scope | null>(null);
const scope = computed((): Scope => {
  const wanted = chosenScope.value ?? 'selected';
  return wanted === 'selected' && !selected.value ? 'view' : wanted;
});

const listedHexes = computed((): { level: HexLevel; hexes: readonly GridHex[] } | null => {
  if (scope.value === 'selected') return selected.value;
  if (scope.value === 'everywhere') return { level: WORLD_LEVEL, hexes: hexesOfLevel(WORLD_LEVEL) };
  return view.value && { level: view.value.level, hexes: hexesIn(view.value.box, view.value.level) };
});

const shownGroups = computed(() => tableGroups(layers.value));
const {
  value: coverage,
  error,
  retry,
} = useSettledLoad({
  input: () =>
    listedHexes.value && {
      ...listedHexes.value,
      isSkippingSea: scope.value !== 'selected',
      // All life last too, for the records.
      groups: [...shownGroups.value, null],
    },
  load: loadCoverage,
  settle: () => (scope.value === 'view' ? VIEW_SETTLE : 0),
});

const sort = ref<HexSort>({ column: 0, isDescending: false });
const nameOf = (hex: GridHex) => placeName(centreOf(hex), towns.value);
const rows = computed(() => (coverage.value ? hexRows(coverage.value, shownGroups.value.length) : []));
const sorted = computed(() => sortHexRows(rows.value, sort.value, (place) => placeName(place, towns.value)));

const columns = computed((): { column: HexColumn; label: string; isNumber: boolean }[] => [
  { column: 'place', label: 'Hexagon', isNumber: false },
  ...(coverage.value?.groups.slice(0, shownGroups.value.length) ?? []).map(({ title }, index) => ({
    column: index,
    label: title,
    isNumber: false,
  })),
  { column: 'records', label: 'Records', isNumber: true },
  { column: 'land', label: 'Land', isNumber: true },
]);

function sortBy(column: HexColumn) {
  const isSame = sort.value.column === column;
  sort.value = { column, isDescending: isSame && !sort.value.isDescending };
}

function ariaSort(column: HexColumn) {
  if (sort.value.column !== column) return 'none';
  return sort.value.isDescending ? 'descending' : 'ascending';
}

const pickedNames = computed(() => new Set(picked.value.map(({ level, place }) => `${level} ${place}`)));
const isPicked = ({ hex }: HexRow) => pickedNames.value.has(`${hex.level} ${hex.place}`);

/** Whether a place is on the part of the map clear of the panels. */
function isInView([lng, lat]: readonly [number, number]) {
  if (!view.value) return false;
  const { west, south, east, north } = view.value.box;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

function pick({ hex }: HexRow, event: MouseEvent) {
  isPickingHere = true;
  pickHex(hex, event.shiftKey);
  isPickingHere = false;
  const place = centreOf(hex);
  if (!isInView(place)) $flyTo.set({ kind: 'point', lng: place[0], lat: place[1], zoom: $mapView.get().zoom });
}

const scroller = useTemplateRef<HTMLElement>('scroller');
const { first, last, above, below, update } = useFixedRows(scroller, () => sorted.value.length, ROW_HEIGHT);
const drawnRows = computed(() => sorted.value.slice(first.value, last.value));
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex items-center gap-1.5 border-b border-border px-3 py-2.5" role="group" aria-label="Which hexagons">
      <FilterChip :is-on="scope === 'selected'" :disabled="!selected" @click="chosenScope = 'selected'">
        Selected
      </FilterChip>
      <FilterChip :is-on="scope === 'view'" @click="chosenScope = 'view'">In view</FilterChip>
      <FilterChip :is-on="scope === 'everywhere'" @click="chosenScope = 'everywhere'">Everywhere</FilterChip>
      <span v-if="coverage" class="ml-auto text-xs text-subtle tabular-nums" role="status">
        {{ hexagonsText(rows.length) }}
      </span>
    </div>

    <InlineAlert v-if="error" class="m-4" :kind="error" @retry="retry">The hexagons could not be listed.</InlineAlert>
    <ListSkeleton v-else-if="!coverage" class="px-1.5 pt-2" :rows="8" label="Loading hexagons" />
    <div v-else ref="scroller" class="min-h-0 flex-1 overflow-auto overscroll-contain" @scroll.passive="update">
      <table class="hex-table" :aria-rowcount="sorted.length">
        <colgroup>
          <col />
          <col v-for="group in shownGroups" :key="group ?? ''" class="w-34" />
          <col class="w-20.5" />
          <col class="w-17" />
        </colgroup>
        <thead>
          <tr>
            <th
              v-for="{ column, label, isNumber } in columns"
              :key="column"
              scope="col"
              :aria-sort="ariaSort(column)"
              :class="isNumber ? 'text-right' : 'text-left'"
            >
              <button
                type="button"
                class="sort-button"
                :class="{ sorted: sort.column === column }"
                @click="sortBy(column)"
              >
                <span class="truncate">{{ label }}</span>
                <span v-if="sort.column === column" aria-hidden="true">{{ sort.isDescending ? '▼' : '▲' }}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="above" aria-hidden="true" :style="{ height: `${above}px` }"></tr>
          <tr
            v-for="row in drawnRows"
            :key="row.hex.place"
            class="hex-row"
            :class="{ picked: isPicked(row) }"
            @click="pick(row, $event)"
            @pointerenter="$hoveredHex.set(row.hex)"
            @pointerleave="$hoveredHex.set(null)"
          >
            <th scope="row" class="text-left font-normal">
              <button type="button" class="block w-full truncate text-left" :aria-pressed="isPicked(row)">
                {{ nameOf(row.hex) }}
              </button>
            </th>
            <td v-for="(step, index) in row.steps" :key="index">
              <span class="flex items-center gap-2 whitespace-nowrap"
                ><StepSquare :step="step" />{{ SHORT_RECORDING_LABELS[step] }}</span
              >
            </td>
            <td class="text-right">{{ amountText(row.records) }}</td>
            <td class="text-right">{{ Math.round(row.land) }}%</td>
          </tr>
          <tr v-if="below" aria-hidden="true" :style="{ height: `${below}px` }"></tr>
        </tbody>
      </table>
    </div>
    <p class="border-t border-border px-4 py-2.5 text-xs text-subtle">
      Click a row to find it on the map. Shift-click to pick more than one.
    </p>
  </div>
</template>

<style scoped>
.hex-table {
  width: 100%;
  min-width: 34rem;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}
.hex-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 2.25rem;
  padding: 0 0.5rem;
  background: var(--surface-2);
}
.hex-table :is(th, td):first-child {
  padding-left: 1rem;
}
.hex-table :is(th, td):last-child {
  padding-right: 1rem;
}
.sort-button {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  max-width: 100%;
  height: 1.75rem;
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 400;
}
.sort-button:hover {
  color: var(--text);
}
.sort-button.sorted {
  color: var(--text);
  box-shadow: inset 0 -2px var(--accent);
}
.hex-row {
  cursor: pointer;
}
.hex-row > * {
  height: 36px;
  padding: 0 0.5rem;
  border-top: 1px solid var(--border);
}
.hex-row:hover {
  background: var(--surface-2);
}
.hex-row.picked {
  background: var(--accent-soft);
}
.hex-row.picked > :first-child {
  box-shadow: inset 2px 0 var(--accent);
}
</style>
