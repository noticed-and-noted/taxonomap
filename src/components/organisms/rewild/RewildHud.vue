<script setup lang="ts">
/** What floats over the valley: the year, the land's three gauges, and the switch between the view and the food web. */
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { LAST_YEAR } from '~/lib/rewild/game';
import type { Land } from '~/lib/rewild/types';

defineProps<{ year: number; land: Land; isOver: boolean }>();
defineEmits<{ leave: [] }>();
const view = defineModel<'valley' | 'web'>('view', { required: true });

const VIEWS = [
  { value: 'valley', label: 'Valley' },
  { value: 'web', label: 'Food web' },
] as const;

const GAUGES = [
  { part: 'soil', label: 'Soil' },
  { part: 'water', label: 'Water' },
  { part: 'shade', label: 'Shade' },
] as const;
</script>

<template>
  <div class="hud">
    <div class="chip">
      <QuietIconButton icon="arrow-left" label="Leave this valley" @click="$emit('leave')" />
      <p class="pr-3 leading-tight tabular-nums">
        Year {{ year }}<span v-if="!isOver" class="text-subtle"> of {{ LAST_YEAR }}</span>
      </p>
    </div>
    <div class="chip gauges">
      <div v-for="{ part, label } in GAUGES" :key="part">
        <span class="text-muted" aria-hidden="true">{{ label }}</span>
        <div
          class="gauge"
          role="meter"
          :aria-label="label"
          :aria-valuenow="Math.round(land[part] * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <span :style="{ width: `${land[part] * 100}%` }" />
        </div>
      </div>
    </div>
    <SegmentedControl v-model="view" legend="What to show" :options="VIEWS" class="view-switch" />
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  inset: 0.75rem 0.75rem auto;
  z-index: 3;
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.chip {
  display: flex;
  align-items: center;
  min-height: 2.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  white-space: nowrap;
}

.gauges {
  gap: 0.875rem;
  padding: 0 0.75rem;
  font-size: 0.75rem;
}

.gauge {
  width: 3rem;
  height: 0.25rem;
  margin-top: 0.125rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.gauge span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ramp-4);
  transition: width var(--dur-slow) var(--ease);
}

.view-switch {
  min-height: 2.5rem;
  margin-left: auto;
}

.view-switch :deep(label) {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  white-space: nowrap;
}

@media (max-width: 479.98px) {
  .hud {
    inset-inline: 0.5rem;
    gap: 0.375rem;
    font-size: 0.8125rem;
  }

  .gauges {
    gap: 0.5rem;
    padding: 0 0.5rem;
  }

  .chip p {
    padding-right: 0.5rem;
  }

  .gauge {
    width: 1.5rem;
  }

  .chip p span {
    display: none;
  }

  .view-switch :deep(label) {
    padding-inline: 0.5rem;
  }
}
</style>
