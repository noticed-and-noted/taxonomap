<script setup lang="ts">
/** An IUCN Red List category as its code on its colour. Name the category beside it, on screen or for screen readers. */
import type { redListLabel } from '~/lib/species/about';

defineProps<{ category: NonNullable<ReturnType<typeof redListLabel>> }>();
</script>

<template>
  <span class="rounded-full px-1.5 font-medium" :style="category.colours" aria-hidden="true">{{ category.code }}</span>
</template>
