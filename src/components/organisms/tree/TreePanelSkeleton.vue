<script setup lang="ts">
/**
 * Loading stand-in for the tree's details panel, in its loaded shape: the group's photo and count, the rank
 * track, the filter and the sub-group rows. On phones it is the sheet's bar, with the rest clipped below.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import SkeletonLine from '~/components/molecules/SkeletonLine.vue';
import TreeRowsSkeleton from '~/components/organisms/tree/TreeRowsSkeleton.vue';

defineProps<{ isSheet: boolean }>();

/** Kingdom to Species. */
const RANK_COUNT = 7;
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
    <div class="-mx-4 flex min-h-0 flex-1 flex-col border-t border-border px-4 pt-4">
      <div class="flex gap-[3px]">
        <SkeletonLine v-for="rank in RANK_COUNT" :key="rank" class="flex-1 pb-1.5 text-[0.8125rem]" width="90%" />
      </div>
      <SkeletonLine class="mt-4 text-[0.8125rem]" width="6rem" />
      <SkeletonBlock height="2.125rem" class="mt-2 shrink-0" />
      <TreeRowsSkeleton />
    </div>
  </div>
</template>
