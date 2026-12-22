<script setup lang="ts">
/** What sizes the tree's groups, in its chart and its list alike: a text button in the list's search band. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';

import ChoiceMenu, { type MenuChoice } from '~/components/molecules/ChoiceMenu.vue';
import type { TreeMetric } from '~/lib/tree/groups';
import { $treeMetric } from '~/stores/tree';

const METRIC_LABELS: Record<TreeMetric, string> = { records: 'Records', species: 'Species' };
const CHOICES: readonly MenuChoice<TreeMetric>[] = [
  { value: 'records', label: METRIC_LABELS.records },
  { value: 'species', label: METRIC_LABELS.species },
];

const storedMetric = useStore($treeMetric);
const metric = computed({
  get: () => storedMetric.value,
  set: (nextMetric) => $treeMetric.set(nextMetric),
});
</script>

<template>
  <ChoiceMenu
    v-model="metric"
    :label="`Size by: ${METRIC_LABELS[metric]}`"
    :text="METRIC_LABELS[metric]"
    :choices="CHOICES"
  />
</template>
