<script setup lang="ts">
/**
 * The results panel's stats strip: how many records and species, and how recent the newest record is.
 * In a short results panel (a half or peek bottom sheet: the `results` container under 40rem tall) it folds to one
 * line of the three figures, without this year's change, to leave room for the list.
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
    <div class="stat px-4 py-3">
      <dt class="text-xs text-subtle">Records</dt>
      <dd class="stat-value mt-0.5 text-lg leading-tight font-medium tabular-nums">
        <SkeletonBlock v-if="count === null" height="1.5rem" width="4rem" label="Counting records" />
        <template v-else>{{ compact(count) }}</template>
      </dd>
      <dd class="stat-extra h-4 leading-4"><TrendTicker :change="recent?.trend?.records" /></dd>
    </div>
    <div class="stat border-l border-border px-4 py-3">
      <dt class="text-xs text-subtle">Species</dt>
      <dd class="stat-value mt-0.5 text-lg leading-tight font-medium tabular-nums">
        <SkeletonBlock v-if="speciesTotal === null" height="1.5rem" width="3rem" label="Counting species" />
        <template v-else>{{ compact(speciesTotal) }}</template>
      </dd>
      <dd class="stat-extra h-4 leading-4"><TrendTicker :change="recent?.trend?.species" /></dd>
    </div>
    <div class="stat border-l border-border px-4 py-3">
      <dt class="text-xs text-subtle">Latest<span class="stat-long"> record</span></dt>
      <dd class="stat-value mt-0.5 text-lg leading-tight font-medium">
        <SkeletonBlock v-if="recent === undefined" height="1.5rem" width="5rem" label="Finding the latest record" />
        <template v-else-if="recent.newest && recordDate(recent.newest)">
          {{ capitalise(timeAgo(recordDate(recent.newest)!)) }}
        </template>
        <template v-else>–</template>
      </dd>
      <dd v-if="recent?.newest" class="stat-extra h-4 text-xs leading-4 text-muted tabular-nums">
        {{ recordShortDate(recent.newest, thisYear) }}
      </dd>
    </div>
  </dl>
</template>

<style scoped>
@container results (max-height: 40rem) {
  .results-stats {
    display: flex;
    align-items: baseline;
    gap: 1rem;
    padding: 0.5rem 1rem;
    white-space: nowrap;
  }

  .stat {
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
    padding: 0;
    border-left: 0;
  }

  .stat-value {
    margin: 0;
    font-size: 0.875rem;
  }

  .stat-long,
  .stat-extra {
    display: none;
  }
}
</style>
