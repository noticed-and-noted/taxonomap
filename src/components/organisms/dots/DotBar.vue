<script setup lang="ts">
/** A thin bar for a count against the most in its list. */
defineProps<{ count: number; most: number }>();

/** The shortest bar, as a share of the longest, so a small count still shows one. */
const MIN_SHARE = 0.03;
</script>

<template>
  <span class="block h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
    <span
      class="block h-full rounded-full bg-[var(--ramp-4)]"
      :style="{ width: `${Math.max(MIN_SHARE, count / most) * 100}%` }"
    ></span>
  </span>
</template>
