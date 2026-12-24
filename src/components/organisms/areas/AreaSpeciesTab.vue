<script setup lang="ts">
/** The selected area's species, most recorded first, in the results panel's own list with its group filter. */
import { computed, toRef } from 'vue';
import FilterMenu, { type FilterChoice } from '~/components/molecules/FilterMenu.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ResultsSpeciesList from '~/components/organisms/cell/ResultsSpeciesList.vue';
import { useHexSummary } from '~/composables/useHexSummary';
import type { OccurrenceFilter } from '~/lib/gbif';

const props = defineProps<{ area: OccurrenceFilter | null }>();

const summary = useHexSummary(toRef(props, 'area'));
const { loading, error, count, classes, group, species, reload } = summary;

const groupChoices = computed<FilterChoice<number | null>[]>(() => [
  { value: null, label: 'All groups', ...(count.value !== null && { count: count.value }) },
  ...classes.value.map(({ key, common, name, records }) => ({ value: key, label: common ?? name, count: records })),
]);
</script>

<template>
  <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
    This area’s species could not be listed.
  </InlineAlert>
  <div v-else class="flex min-h-0 flex-1 flex-col px-4">
    <ResultsSpeciesList
      :rows="species"
      :area="area"
      :is-loading="loading || (summary.isLoadingMore.value && !species.length)"
      :has-more="summary.hasMoreSpecies.value"
      :is-loading-more="summary.isLoadingMore.value"
      :more-error="summary.moreError.value"
      @more="summary.loadMoreSpecies"
    >
      <template #search-actions>
        <FilterMenu
          v-model="group"
          label="Filter by group"
          placeholder="Search groups"
          no-match-text="No groups match"
          :choices="groupChoices"
          :disabled="loading"
        />
      </template>
    </ResultsSpeciesList>
  </div>
</template>
