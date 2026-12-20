<script setup lang="ts">
/** A 32 px icon tile leading a list row or menu option: `--surface-3`, or filled in accent for the main choice. */
import UiIcon, { type IconName } from '~/components/atoms/UiIcon.vue';

defineProps<{ icon: IconName; isAccent?: boolean }>();
</script>

<template>
  <span class="icon-tile" :class="{ 'is-accent': isAccent }" aria-hidden="true">
    <UiIcon :name="icon" size="1.125rem" />
  </span>
</template>

<style scoped>
.icon-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius);
  background: var(--surface-3);
  color: var(--text-muted);
}

.icon-tile.is-accent {
  background: var(--accent);
  color: var(--accent-contrast);
}
</style>
