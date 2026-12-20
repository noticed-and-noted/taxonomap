<script setup lang="ts">
/**
 * A list's empty view, in Raycast's manner: an icon tile, a title, a line under it, then buttons (`actions` slot,
 * `.row-action`s). Never shown while loading: skeleton rows hold the place until the count is in.
 */
import IconTile from './IconTile.vue';
import type { IconName } from '~/components/atoms/UiIcon.vue';

defineProps<{ icon: IconName; title: string; detail?: string | undefined }>();
</script>

<template>
  <div class="empty-state" role="status">
    <IconTile :icon="icon" />
    <p class="title">{{ title }}</p>
    <p v-if="detail" class="detail">{{ detail }}</p>
    <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.empty-state {
  display: grid;
  justify-items: center;
  gap: 0.375rem;
  padding: 2rem 1rem;
  text-align: center;
}

.title {
  margin: 0.375rem 0 0;
  font-size: 0.875rem;
  font-weight: 500;
}

.detail {
  margin: 0;
  color: var(--text-subtle);
  font-size: 0.8125rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.375rem;
  margin-top: 0.5rem;
}
</style>
