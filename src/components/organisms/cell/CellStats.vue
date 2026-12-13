<script setup lang="ts">
/** The cell panel's Stats tab: richness, how well the cell is recorded, and species worth looking for. */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import { useCellStats } from '~/composables/useCellStats';
import StatsLookFor from './StatsLookFor.vue';
import StatsRecording from './StatsRecording.vue';
import StatsRichness from './StatsRichness.vue';

const props = defineProps<{ months: readonly number[] }>();

const {
  loading,
  error,
  summary,
  blocks,
  groups,
  neighboursLoading,
  underRecorded,
  neighbourBenchmark,
  benchmarkLoading,
  span,
  notSeenLoading,
  notSeen,
  reload,
} = useCellStats();
</script>

<template>
  <InlineAlert v-if="error" :kind="error" @retry="reload">
    {{
      error === 'unavailable'
        ? 'GBIF is busy right now, so this cell’s stats could not be worked out.'
        : 'This cell’s stats could not be worked out.'
    }}
  </InlineAlert>

  <div v-else-if="loading || !summary" class="space-y-3" role="status" aria-label="Working out this cell’s stats">
    <SkeletonBlock height="5.5rem" />
    <SkeletonBlock height="2.75rem" />
    <ListSkeleton label="Loading stats" :rows="4" />
  </div>

  <div v-else class="stats">
    <StatsRichness
      :summary="summary"
      :blocks="blocks"
      :groups="groups"
      :neighbours="neighbourBenchmark"
      :is-comparing="benchmarkLoading"
    />
    <StatsRecording :summary="summary" :months="props.months" :ceiling="neighbourBenchmark?.high ?? null" />
    <StatsLookFor
      v-model:span="span"
      :under-recorded="underRecorded"
      :under-loading="neighboursLoading"
      :not-seen="notSeen"
      :not-seen-loading="notSeenLoading"
    />
  </div>
</template>

<style scoped>
.stats > * {
  padding-block: 1.25rem;
}
/* Richness ends in the groups' list, which draws its own bottom border, so no hairline follows its legend. */
.stats > :first-child {
  padding-block: 0.5rem 1.25rem;
}
.stats > :nth-child(n + 3) {
  border-top: 1px solid var(--border);
}
</style>
