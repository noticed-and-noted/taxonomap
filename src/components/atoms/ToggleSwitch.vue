<script setup lang="ts">
/** A full-width on/off row: a name, an optional line under it, and a sliding switch. */
import { useId } from 'vue';

defineProps<{ label: string; detail?: string; disabled?: boolean }>();
const checked = defineModel<boolean>({ required: true });

const uniqueId = useId();
</script>

<template>
  <button
    type="button"
    role="switch"
    class="toggle-switch"
    :aria-checked="checked"
    :disabled="disabled"
    :aria-labelledby="`${uniqueId}-label`"
    :aria-describedby="detail ? `${uniqueId}-detail` : undefined"
    @click="checked = !checked"
  >
    <span class="min-w-0 flex-1">
      <span :id="`${uniqueId}-label`" class="block">{{ label }}</span>
      <span v-if="detail" :id="`${uniqueId}-detail`" class="detail">{{ detail }}</span>
    </span>
    <span class="track" aria-hidden="true"><span class="knob"></span></span>
  </button>
</template>

<style scoped>
.toggle-switch {
  display: flex;
  align-items: center;
  gap: 1rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0;
  font-size: 0.8125rem;
  text-align: left;
  cursor: pointer;
}
.toggle-switch:disabled {
  cursor: default;
}
.toggle-switch:disabled .track {
  opacity: 0.5;
}
.detail {
  display: block;
  margin-top: 0.125rem;
  font-size: 0.75rem;
  color: var(--text-subtle);
}
.track {
  position: relative;
  flex-shrink: 0;
  width: 2.5rem;
  height: 1.5rem;
  border-radius: 0.75rem;
  background: var(--surface-3);
  transition: background var(--dur-fast) var(--ease);
}
.knob {
  position: absolute;
  top: 0.1875rem;
  left: 0.1875rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 50%;
  background: var(--text-muted);
  transition: left var(--dur-fast) var(--ease);
}
.toggle-switch[aria-checked='true'] .track {
  background: var(--accent);
}
.toggle-switch[aria-checked='true'] .knob {
  left: 1.1875rem;
  background: var(--accent-contrast);
}
</style>
