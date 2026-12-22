<script setup lang="ts">
/**
 * Loading stand-in for rows of the cell's records list, laid out as HexRecordRow's `palette` look lays them (photo,
 * two lines of name, short date and type code), so the loaded rows land where the skeleton was.
 */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';

defineProps<{ label: string; rows: number }>();
</script>

<template>
  <div role="status" :aria-label="label">
    <div
      v-for="row in rows"
      :key="row"
      class="flex items-center border-b-2 border-transparent pl-2.5"
      aria-hidden="true"
    >
      <SkeletonBlock width="2rem" height="2rem" class="mr-2.5 shrink-0" />
      <span class="flex h-11.5 min-w-0 flex-1 flex-col justify-center gap-1 pr-2.5">
        <SkeletonBlock :width="`${45 + ((row * 23) % 40)}%`" height="0.8rem" />
        <SkeletonBlock :width="`${30 + ((row * 17) % 25)}%`" height="0.65rem" />
      </span>
      <span class="flex w-[4.5rem] shrink-0 justify-end pr-2"><SkeletonBlock width="2.5rem" height="0.75rem" /></span>
      <span class="flex w-12 shrink-0 justify-center pr-2.5">
        <SkeletonBlock width="2rem" height="1rem" rounded="sm" />
      </span>
    </div>
  </div>
</template>
