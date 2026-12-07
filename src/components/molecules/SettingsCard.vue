<script setup lang="ts">
/**
 * A closed Settings row that opens to one card of hairline-divided settings. Each setting in the slot is a
 * `.setting-row` with a `.setting-label` on the left of its control; a `SegmentedControl` there takes
 * `.setting-toggle`.
 */
import { ref, useId } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';

const isOpen = ref(false);
const bodyId = useId();
</script>

<template>
  <div class="rounded-md border border-border text-[0.8125rem]">
    <button
      type="button"
      class="settings-toggle flex h-10 w-full items-center gap-2 px-3"
      :aria-expanded="isOpen"
      :aria-controls="bodyId"
      @click="isOpen = !isOpen"
    >
      <UiIcon name="sliders" class="text-muted" />
      <span class="font-medium">Settings</span>
      <span class="ml-auto text-muted">{{ isOpen ? 'Done' : 'Change' }}</span>
      <UiIcon name="chevron-down" class="chevron text-muted" :class="{ 'is-open': isOpen }" />
    </button>

    <div v-show="isOpen" :id="bodyId" class="settings-body divide-y divide-border border-t border-border">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.chevron {
  transition: transform var(--dur) var(--ease);
}
.chevron.is-open {
  transform: rotate(180deg);
}
.settings-body :deep(.setting-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem 0.75rem;
  padding: 0.5rem 0.75rem;
}
.settings-body :deep(.setting-label) {
  display: inline-flex;
  align-items: center;
  gap: 0.125rem;
  font-weight: 500;
  white-space: nowrap;
}
.settings-body :deep(.setting-toggle) {
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
@media (pointer: coarse) {
  .settings-toggle {
    height: 2.75rem;
  }
  .settings-body :deep(.setting-toggle label) {
    padding-block: 0.625rem;
  }
}
</style>
