<script setup lang="ts">
/** A settings row with a slider and its value as a percentage. */
import { computed, useId } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';

const {
  hint = '',
  min = 0,
  max = 1,
  step = 0.05,
} = defineProps<{
  label: string;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
}>();
const value = defineModel<number>({ required: true });

const percent = computed(() => `${Math.round(value.value * 100)}%`);
// Unique per instance: the rail flyout and the phone sheet can both render one.
const inputId = `slider-${useId()}`;
</script>

<template>
  <FieldRow :label="label" :hint="hint" :label-for="inputId">
    <input
      :id="inputId"
      v-model.number="value"
      type="range"
      class="slider"
      :min="min"
      :max="max"
      :step="step"
      :aria-valuetext="percent"
    />
    <span class="w-9 text-right text-xs text-muted tabular-nums" aria-hidden="true">{{ percent }}</span>
  </FieldRow>
</template>

<style scoped>
.slider {
  width: 7rem;
  min-height: 2.75rem;
  accent-color: var(--accent);
  cursor: pointer;
}

@media (min-width: 640px) {
  .slider {
    min-height: 1.5rem;
  }
}
</style>
