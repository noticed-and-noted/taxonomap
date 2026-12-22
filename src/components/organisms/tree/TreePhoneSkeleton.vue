<script setup lang="ts">
/** The phone's tree while it loads or finds a group: its path, chart and bar in their places, the sheet if it is open. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';

import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import TreeBackLink from '~/components/organisms/tree/TreeBackLink.vue';
import TreeRowsSkeleton from '~/components/organisms/tree/TreeRowsSkeleton.vue';
import TreeSkeleton from '~/components/organisms/tree/TreeSkeleton.vue';
import { $treeSheetSnap, TREE_SHEET } from '~/stores/tree';

const props = defineProps<{ isLandscape: boolean }>();

const sheetSnap = useStore($treeSheetSnap);
/** The details' place: a side panel, the sheet as it was left (never more than half, as its rows are made up), or the bar. */
const detailsPlace = computed(() => {
  if (props.isLandscape) return 'inset-y-0 right-0 w-(--phone-panel-width) border-l fixed z-20';
  if (sheetSnap.value !== TREE_SHEET.closed) return 'inset-x-0 bottom-0 top-[45%] rounded-t-lg border-t absolute';
  return 'right-3 left-[calc(var(--header-gap)+var(--back-room))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] h-14 rounded-full border absolute';
});
const hasRows = computed(() => props.isLandscape || sheetSnap.value !== TREE_SHEET.closed);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-1" role="status" aria-label="Loading the tree">
    <div class="flex h-11 items-center"><SkeletonBlock width="11rem" height="1.25rem" /></div>
    <div class="relative min-h-0 flex-1">
      <TreeSkeleton layout="blocks" />
    </div>
    <div class="overflow-hidden border-border bg-surface" :class="detailsPlace">
      <template v-if="hasRows">
        <TreeRowsSkeleton class="mx-4" aria-hidden="true" />
        <TreeBackLink is-docked />
      </template>
    </div>
    <TreeBackLink v-if="!hasRows" :is-docked="false" />
  </div>
</template>
