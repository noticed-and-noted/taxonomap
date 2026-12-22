<script setup lang="ts">
/**
 * Loading stand-in for the tree's details panel, in its loaded shape: the group's photo and name, its
 * figures, the rank track, the search and the sub-group rows.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import SkeletonLine from '~/components/molecules/SkeletonLine.vue';
import TreeRowsSkeleton from '~/components/organisms/tree/TreeRowsSkeleton.vue';

/** The stats strip's figures. */
const STAT_COUNT = 3;
</script>

<template>
  <div class="flex flex-col overflow-hidden rounded-lg border border-border bg-surface" aria-hidden="true">
    <div class="flex shrink-0 items-center gap-3.5 border-b border-border px-4 py-3.5">
      <SkeletonBlock width="3.5rem" height="3.5rem" class="shrink-0" />
      <div class="min-w-0 flex-1">
        <SkeletonLine class="text-[1.4375rem] leading-tight" width="8rem" />
        <SkeletonLine class="mt-0.5 text-[0.8125rem]" width="10rem" />
      </div>
    </div>
    <div class="h-12 shrink-0 border-b border-border"></div>
    <div class="grid shrink-0 grid-cols-[1fr_1fr_1.4fr] border-b border-border">
      <div v-for="cell in STAT_COUNT" :key="cell" class="px-4 py-3">
        <SkeletonLine class="text-xs" width="3rem" />
        <SkeletonLine class="mt-0.5 text-lg leading-tight" width="4rem" />
        <SkeletonLine class="text-xs leading-4" width="4rem" />
      </div>
    </div>
    <div class="h-11 shrink-0 border-b border-border"></div>
    <div class="h-13 shrink-0 border-b border-border bg-surface-2"></div>
    <div class="flex min-h-0 flex-1 flex-col px-4"><TreeRowsSkeleton /></div>
  </div>
</template>
