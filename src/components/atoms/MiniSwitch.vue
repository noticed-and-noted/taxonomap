<script setup lang="ts">
/** A small sliding switch without its words, for a dense list's rows: 32 × 18 px, in a 44 px target on phones. */
defineProps<{
  /** What it turns on and off. */
  label: string;
}>();
const isOn = defineModel<boolean>({ required: true });
</script>

<template>
  <button
    type="button"
    role="switch"
    class="mini-switch"
    :aria-checked="isOn"
    :aria-label="label"
    @click="isOn = !isOn"
  >
    <span class="track" aria-hidden="true"></span>
  </button>
</template>

<style scoped>
.mini-switch {
  position: relative;
  flex: none;
  width: 2rem;
  height: 1.125rem;
  border-radius: 0.5625rem;
}
.track {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border-strong);
  border-radius: inherit;
  transition:
    background-color var(--dur-fast) var(--ease),
    border-color var(--dur-fast) var(--ease);
}
.track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  background: var(--text-muted);
  transition: transform var(--dur-fast) var(--ease);
}
.mini-switch[aria-checked='true'] .track {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.mini-switch[aria-checked='true'] .track::after {
  background: var(--accent);
  transform: translateX(0.875rem);
}
@media (max-width: 767px), (pointer: coarse) {
  .mini-switch::before {
    content: '';
    position: absolute;
    inset: -0.8125rem -0.375rem;
  }
}
</style>
