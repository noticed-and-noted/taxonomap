<script setup lang="ts">
/**
 * A quiet square icon button for a window's title bar or search band: 32 px (44 px on touch screens and phones),
 * `--text-subtle` until hovered, pressed or open. `isActive` keeps it lifted; `hasDot` marks a setting other than
 * the default with a small accent dot.
 */
import UiIcon, { type IconName } from '~/components/atoms/UiIcon.vue';

defineProps<{
  icon: IconName;
  /** The button's accessible name. */
  label: string;
  isActive?: boolean;
  hasDot?: boolean;
}>();
</script>

<template>
  <button type="button" class="quiet-icon-button" :class="{ 'is-active': isActive }" :aria-label="label">
    <UiIcon :name="icon" size="1.125rem" />
    <span v-if="hasDot" class="dot" aria-hidden="true"></span>
  </button>
</template>

<style scoped>
.quiet-icon-button {
  position: relative;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius);
  color: var(--text-subtle);
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.quiet-icon-button:hover,
.quiet-icon-button.is-active,
.quiet-icon-button[aria-expanded='true'] {
  background: var(--surface-3);
  color: var(--text);
}

.quiet-icon-button:disabled {
  opacity: 0.45;
  pointer-events: none;
}

.dot {
  position: absolute;
  top: 0.375rem;
  right: 0.375rem;
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 50%;
  background: var(--accent);
}

@media (max-width: 767px), (pointer: coarse) {
  .quiet-icon-button {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
