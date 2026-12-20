<script setup lang="ts">
/**
 * The results panel's stats strip: how many records and species, and how recent the newest record is.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import TrendTicker from '~/components/atoms/TrendTicker.vue';
import type { RecentActivity } from '~/composables/useHexSummary';
import { capitalise, compact, timeAgo } from '~/lib/format';
import { recordDate, recordShortDate } from '~/lib/record-fields';

defineProps<{
  /** Records matched, or null while counting. */
  count: number | null;
  /** Distinct species (GBIF's estimate), or null while counting. */
  speciesTotal: number | null;
  /** The newest record and the last year's trend: undefined while they load. */
  recent: RecentActivity | undefined;
}>();

const thisYear = new Date().getFullYear();
</script>

<template>
  <dl class="results-stats grid grid-cols-[1fr_1fr_1.4fr] border-b border-border" aria-live="polite">
    <div class="px-4 py-3">
      <dt class="text-xs text-subtle">Records</dt>
      <dd class="mt-0.5 text-lg leading-tight font-medium tabular-nums">
        <SkeletonBlock v-if="count === null" height="1.5rem" width="4rem" label="Counting records" />
        <template v-else>{{ compact(count) }}</template>
      </dd>
      <dd class="h-4 leading-4"><TrendTicker :change="recent?.trend?.records" /></dd>
    </div>
    <div class="border-l border-border px-4 py-3">
      <dt class="text-xs text-subtle">Species</dt>
      <dd class="mt-0.5 text-lg leading-tight font-medium tabular-nums">
        <SkeletonBlock v-if="speciesTotal === null" height="1.5rem" width="3rem" label="Counting species" />
        <template v-else>{{ compact(speciesTotal) }}</template>
      </dd>
      <dd class="h-4 leading-4"><TrendTicker :change="recent?.trend?.species" /></dd>
    </div>
    <div class="border-l border-border px-4 py-3">
      <dt class="text-xs text-subtle">Latest record</dt>
      <dd class="mt-0.5 text-lg leading-tight font-medium">
        <SkeletonBlock v-if="recent === undefined" height="1.5rem" width="5rem" label="Finding the latest record" />
        <template v-else-if="recent.newest && recordDate(recent.newest)">
          {{ capitalise(timeAgo(recordDate(recent.newest)!)) }}
        </template>
        <template v-else>–</template>
      </dd>
      <dd v-if="recent?.newest" class="h-4 text-xs leading-4 text-muted tabular-nums">
        {{ recordShortDate(recent.newest, thisYear) }}
      </dd>
    </div>
  </dl>
</template>
