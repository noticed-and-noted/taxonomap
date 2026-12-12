<script setup lang="ts">
/**
 * The Stats tab's last section, species worth looking for, under one toggle: those common in the cells around
 * this one but rare in it (under-recorded), and those recorded here before but not in recent years.
 */
import { ref } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import type { NotSeenRow, UnderRecordedRow } from '~/composables/useCellStats';
import { compact, full } from '~/lib/format';
import { NOT_SEEN_SPANS, type NotSeenSpan } from '~/lib/stats/notSeen';

defineProps<{
  underRecorded: readonly UnderRecordedRow[];
  underLoading: boolean;
  notSeen: readonly NotSeenRow[];
  notSeenLoading: boolean;
}>();
const span = defineModel<NotSeenSpan>('span', { required: true });

type View = 'under' | 'notSeen';
const VIEWS: { value: View; label: string }[] = [
  { value: 'under', label: 'Under-recorded' },
  { value: 'notSeen', label: 'Not seen lately' },
];
/** SegmentedControl takes string values, so the spans go through it as text. */
const SPAN_OPTIONS = NOT_SEEN_SPANS.map((years) => ({ value: String(years), label: `${years} years` }));
const LIST_ROWS = 5;

const view = ref<View>('under');
</script>

<template>
  <section aria-labelledby="stats-look-for" class="space-y-3">
    <h3 id="stats-look-for" class="font-display text-lg leading-tight">Species to look for</h3>
    <SegmentedControl v-model="view" legend="Species to look for" :options="VIEWS" />

    <template v-if="view === 'under'">
      <p class="text-sm text-muted">
        Common in the cells around this one, but with far fewer records here than its recording of their group suggests.
      </p>
      <ListSkeleton
        v-if="underLoading && !underRecorded.length"
        label="Comparing with the cells around"
        :rows="LIST_ROWS"
      />
      <table v-else-if="underRecorded.length" class="w-full text-sm">
        <thead class="text-xs text-muted">
          <tr>
            <th class="pb-1 text-left font-normal">Species</th>
            <th class="pb-1 text-right font-normal">Here</th>
            <th class="pb-1 text-right font-normal">Expected</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in underRecorded" :key="row.key" class="border-t border-border">
            <td class="py-1.5">
              <span class="flex items-center gap-2">
                <SpeciesThumb :image="row.image" :pending="false" :name="row.scientificName" class="size-8" />
                <span class="min-w-0">
                  <span class="block truncate">{{ row.commonName ?? row.scientificName }}</span>
                  <span v-if="row.commonName" class="sci-name block truncate text-xs text-subtle">
                    {{ row.scientificName }}
                  </span>
                </span>
              </span>
            </td>
            <td class="text-right tabular-nums">{{ full(row.records) }}</td>
            <td class="text-right tabular-nums text-muted">~{{ compact(row.expected) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="rounded-md bg-surface-2 p-3 text-sm text-muted">
        No species stand out: this cell's records match its neighbours'.
      </p>
      <p class="text-xs text-subtle">Worth looking for, or worth checking whether they've been recorded elsewhere.</p>
    </template>

    <template v-else>
      <p class="text-sm text-muted">Recorded here before, but not in the last {{ span }} years.</p>
      <SegmentedControl
        :model-value="String(span)"
        legend="Not seen for"
        :options="SPAN_OPTIONS"
        @update:model-value="span = Number($event) as NotSeenSpan"
      />
      <ListSkeleton
        v-if="notSeenLoading && !notSeen.length"
        label="Finding species not seen lately"
        :rows="LIST_ROWS"
      />
      <ul v-else-if="notSeen.length" class="text-sm">
        <li v-for="row in notSeen" :key="row.key" class="flex items-center gap-2 border-t border-border py-1.5">
          <SpeciesThumb :image="row.image" :pending="false" :name="row.scientificName" class="size-8" />
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ row.commonName ?? row.scientificName }}</span>
            <span class="block truncate text-xs text-subtle">
              {{ full(row.records) }} record{{ row.records === 1 ? '' : 's' }}
            </span>
          </span>
          <span class="text-right text-xs text-muted">
            last seen
            <span class="block font-display text-base text-text tabular-nums">{{ row.lastYear }}</span>
          </span>
        </li>
      </ul>
      <p v-else class="rounded-md bg-surface-2 p-3 text-sm text-muted">
        Every well-recorded species here has been seen in the last {{ span }} years.
      </p>
      <p class="text-xs text-subtle">
        Absence of records isn't proof of absence: a species may simply not have been looked for.
      </p>
    </template>
  </section>
</template>
