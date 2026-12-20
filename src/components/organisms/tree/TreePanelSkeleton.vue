<script setup lang="ts">
/**
 * Loading stand-in for the tree's details panel, in its loaded shape: the group's photo and count, the rank
 * track, the filter and the sub-group rows. On phones it is the sheet's bar, with the rest clipped below.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import SkeletonLine from '~/components/molecules/SkeletonLine.vue';
import TreeRowsSkeleton from '~/components/organisms/tree/TreeRowsSkeleton.vue';

defineProps<{ isSheet: boolean }>();

/** The stats strip's figures. */
const STAT_COUNT = 3;
</script>

<template>
  <div
    class="flex h-full flex-col gap-4 overflow-hidden border-border bg-surface px-4"
    :class="isSheet ? 'rounded-t-lg border-t pt-5' : 'rounded-lg border py-4'"
    aria-hidden="true"
  >
    <div class="flex shrink-0 gap-3.5">
      <SkeletonBlock :width="isSheet ? '3.5rem' : '6rem'" :height="isSheet ? '3.5rem' : '6rem'" class="shrink-0" />
      <div class="flex min-w-0 flex-1 flex-col justify-center">
        <SkeletonLine class="text-[1.625rem] leading-tight" width="8rem" />
        <SkeletonLine class="mt-1.5 text-sm" width="10rem" />
      </div>
    </div>
    <div class="-mx-4 flex min-h-0 flex-1 flex-col border-t border-border">
      <div class="grid shrink-0 grid-cols-[1fr_1fr_1.4fr] border-b border-border">
        <div v-for="cell in STAT_COUNT" :key="cell" class="px-4 py-3">
          <SkeletonLine class="text-xs" width="3rem" />
          <SkeletonLine class="mt-0.5 text-lg leading-tight" width="4rem" />
        </div>
      </div>
      <div class="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
        <SkeletonLine class="text-[0.8125rem]" width="4rem" />
        <SkeletonLine class="text-[0.8125rem]" width="3rem" />
      </div>
      <div class="h-13 shrink-0 border-b border-border bg-surface-2"></div>
      <div class="flex min-h-0 flex-1 flex-col px-4"><TreeRowsSkeleton /></div>
    </div>
  </div>
</template>
