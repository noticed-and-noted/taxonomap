<script setup lang="ts">
/**
 * Loading stand-in for the cell's species list: rows laid out as ResultsSpeciesRow lays them (photo, two lines of
 * name, bar and count) in the list's own scroll box, so the loaded list lands where the skeleton was.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';

/** More than the tallest panel shows; the box clips the rest. */
const ROW_COUNT = 12;
</script>

<template>
  <div class="-mx-4 min-h-0 flex-1 overflow-hidden px-1.5 pt-1.5" role="status" aria-label="Loading species">
    <div
      v-for="row in ROW_COUNT"
      :key="row"
      class="flex items-center gap-2.5 border-b-2 border-transparent px-2.5"
      aria-hidden="true"
    >
      <SkeletonBlock width="2rem" height="2rem" class="shrink-0" />
      <span class="flex h-11.5 min-w-0 flex-1 flex-col justify-center gap-1">
        <SkeletonBlock :width="`${45 + ((row * 23) % 40)}%`" height="0.8rem" />
        <SkeletonBlock :width="`${30 + ((row * 17) % 25)}%`" height="0.65rem" />
      </span>
      <SkeletonBlock width="2.25rem" height="0.25rem" rounded="full" class="shrink-0 max-sm:hidden" />
      <span class="flex w-[2.75rem] shrink-0 justify-end"><SkeletonBlock width="1.5rem" height="0.75rem" /></span>
    </div>
  </div>
</template>
