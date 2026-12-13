<script setup lang="ts">
/**
 * How well each group of life in a cell is recorded: its species found, the fewest it likely holds and its records,
 * sortable by each, the most recorded groups first, in a list that scrolls under its header.
 */
import { computed, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { full } from '~/lib/format';
import { likelySpecies, sortGroups, type GroupRecording, type GroupSortKey } from '~/lib/stats/groups';
import { RECORDING_COLOURS } from '~/lib/stats/recordingColours';

const props = defineProps<{ groups: readonly GroupRecording[] }>();

/** The colour of the dot beside a group whose record counts can't support an estimate. */
const UNESTIMATED_COLOUR = 'var(--surface-3)';

/** The dot colours explained under the table, in the order they read, best first. */
const LEGEND: { label: string; colour: string }[] = [
  { label: 'Well sampled', colour: RECORDING_COLOURS['well recorded'] },
  { label: 'Fairly', colour: RECORDING_COLOURS['fairly recorded'] },
  { label: 'Poorly', colour: RECORDING_COLOURS['poorly recorded'] },
  { label: 'Not estimated', colour: UNESTIMATED_COLOUR },
];

const COLUMNS: { key: GroupSortKey; label: string; align: 'left' | 'right' }[] = [
  { key: 'label', label: 'Group', align: 'left' },
  { key: 'species', label: 'Found', align: 'right' },
  { key: 'likely', label: 'Likely', align: 'right' },
  { key: 'records', label: 'Records', align: 'right' },
];

const sortKey = ref<GroupSortKey>('records');
const isDescending = ref(true);
const sorted = computed(() => sortGroups(props.groups, sortKey.value, isDescending.value));

/** Sorts by a column, or turns the order round when it already is; the numbers start with the most. */
function sortBy(key: GroupSortKey) {
  if (sortKey.value === key) isDescending.value = !isDescending.value;
  else {
    sortKey.value = key;
    isDescending.value = key !== 'label';
  }
}
const ariaSort = (key: GroupSortKey) =>
  sortKey.value === key ? (isDescending.value ? 'descending' : 'ascending') : ('none' as const);
const sortIcon = (key: GroupSortKey) =>
  sortKey.value === key ? (isDescending.value ? 'sort-desc' : 'sort-asc') : 'sort';

/** The dot's colour: the group's recording level, or grey when it has too few records to say. */
function dotColour({ estimate }: GroupRecording): string {
  return estimate ? RECORDING_COLOURS[estimate.level] : UNESTIMATED_COLOUR;
}
</script>

<template>
  <div>
    <div class="max-h-60 overflow-y-auto overscroll-contain border-b border-border">
      <table class="w-full text-xs">
        <thead class="sticky top-0 z-[1] bg-surface text-subtle">
          <tr>
            <th
              v-for="column in COLUMNS"
              :key="column.key"
              scope="col"
              class="header-cell pb-1 font-normal"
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
        <tbody class="tabular-nums">
          <tr v-for="group in sorted" :key="group.label">
            <th scope="row" class="py-0.5 pr-2 text-left font-normal">
              <span class="flex items-center gap-2">
                <span
                  class="size-2 shrink-0 rounded-full"
                  :style="{ background: dotColour(group) }"
                  aria-hidden="true"
                />
                {{ group.label }}
                <span v-if="group.estimate" class="sr-only">, {{ group.estimate.level }}</span>
              </span>
            </th>
            <td class="py-0.5 text-right">{{ full(group.species) }}</td>
            <td class="py-0.5 text-right text-muted">
              {{ likelySpecies(group) === null ? '–' : full(likelySpecies(group)!) }}
            </td>
            <td class="py-0.5 text-right" :class="group.isThin ? 'text-subtle' : 'text-muted'">
              {{ full(group.records) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-subtle" aria-hidden="true">
      <li v-for="item in LEGEND" :key="item.label" class="flex items-center gap-1.5">
        <span class="size-2 shrink-0 rounded-full" :style="{ background: item.colour }" />
        {{ item.label }}
      </li>
    </ul>
  </div>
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
</style>
