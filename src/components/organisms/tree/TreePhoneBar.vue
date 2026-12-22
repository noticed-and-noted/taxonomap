<script setup lang="ts">
/**
 * What the phone's bottom bar says: the picked group's photo, name, rank and records. Docked under the open sheet the
 * photo is square and in line with the list's; floating, it is round, as the bar's ends are. The photo opens the
 * lightbox.
 */
import { computed } from 'vue';

import TreeNodePhoto from '~/components/organisms/tree/TreeNodePhoto.vue';
import { compact, RANK_LABELS } from '~/lib/format';
import type { UsableImage } from '~/lib/gbif';
import { displayName, type TreeNode } from '~/lib/tree/model';

const props = defineProps<{
  node: TreeNode;
  photo: UsableImage | null;
  /** The photo is still being looked up. */
  isPhotoPending: boolean;
  isDocked: boolean;
}>();

const detail = computed(() => {
  const records = `${compact(props.node.records)} records`;
  return props.node.rank === 'ROOT' ? records : `${RANK_LABELS[props.node.rank]} · ${records}`;
});
</script>

<template>
  <TreeNodePhoto :node="node" :photo="photo" :is-pending="isPhotoPending" class="photo" :class="{ docked: isDocked }" />
  <span class="min-w-0 flex-1 text-left leading-tight">
    <span class="block truncate text-[0.9375rem] font-medium">{{ displayName(node) }}</span>
    <span class="mt-0.5 block truncate text-xs text-muted tabular-nums">{{ detail }}</span>
  </span>
</template>

<style scoped>
.photo {
  width: 2.375rem;
  height: 2.375rem;
  border-radius: 1.25rem;
  transition:
    width var(--dur) var(--ease),
    height var(--dur) var(--ease),
    border-radius var(--dur) var(--ease);
}

.photo.docked {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: var(--radius);
}
</style>
