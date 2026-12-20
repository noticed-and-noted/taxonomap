<script setup lang="ts">
/**
 * A settings-style row: its label at the left with an optional line under it, the control at the right (default
 * slot), no hairlines, as macOS settings in the panel's density. `labelFor` ties the label to a field's id; without
 * it the label is plain text and the control names itself. The `leading` slot holds a checkbox before the label.
 */
defineProps<{
  label: string;
  hint?: string | undefined;
  labelFor?: string | undefined;
}>();
</script>

<template>
  <div class="field-row">
    <slot name="leading" />
    <component :is="labelFor ? 'label' : 'span'" :for="labelFor" class="text">
      <span class="label">{{ label }}</span>
      <span v-if="hint" class="hint">{{ hint }}</span>
    </component>
    <slot />
  </div>
</template>

<style scoped>
.field-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3rem;
  padding: 0.5rem;
  border-radius: var(--radius-lg);
  font-size: 0.8125rem;
}

.text {
  flex: 1;
  min-width: 0;
}

.label {
  display: block;
  color: var(--text);
}

.hint {
  display: block;
  margin-top: 0.125rem;
  color: var(--text-subtle);
  font-size: 0.75rem;
}
</style>
