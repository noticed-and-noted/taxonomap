<script setup lang="ts">
/** Loading stand-in for TreeChildList's rows: photo, both names, bar, count and share, at their real sizes. */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SkeletonLine from '~/components/molecules/SkeletonLine.vue';

/** Each placeholder row's common name width, as a percentage. */
const ROW_WIDTHS = [55, 70, 48, 45, 52, 66];
</script>

<template>
  <ol class="-mx-1 mt-2 min-h-0 flex-1 space-y-0.5 overflow-hidden p-1">
    <li
      v-for="width in ROW_WIDTHS"
      :key="width"
      class="flex items-center gap-3 border border-transparent px-2 py-1.5"
      aria-hidden="true"
    >
      <SkeletonBlock width="2.5rem" height="2.5rem" rounded="sm" class="shrink-0" />
      <span class="min-w-0 flex-1 space-y-1.5">
        <span class="block leading-tight">
          <SkeletonLine :width="`${width}%`" />
          <SkeletonLine class="mt-0.5 text-sm" :width="`${width - 15}%`" />
        </span>
        <SkeletonBlock height="0.375rem" rounded="sm" />
      </span>
      <span class="flex w-12 shrink-0 flex-col items-end gap-1">
        <SkeletonLine class="w-full text-sm" width="100%" />
        <SkeletonLine class="w-8 text-xs" width="100%" />
      </span>
      <UiIcon name="chevron-right" class="invisible shrink-0" />
    </li>
  </ol>
</template>
