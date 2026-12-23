<script setup lang="ts">
/** The first or last year a listed species was recorded: a shimmer while it is looked up, nothing if it can't be told. */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';

defineProps<{
  /** Undefined while they are looked up, null when they can't be told. */
  years: { first: number; last: number } | null | undefined;
  which: 'first' | 'last';
}>();
</script>

<template>
  <SkeletonBlock v-if="years === undefined" width="4.5rem" height="0.75rem" label="Loading year" />
  <template v-else-if="years">{{ which }} in {{ years[which] }}</template>
</template>
