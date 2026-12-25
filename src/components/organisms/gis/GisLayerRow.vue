<script setup lang="ts">
/** One map layer: its switch, name and place in the stack and, while it is on, how strongly it shows and its key. */
import { computed } from 'vue';
import MiniSwitch from '~/components/atoms/MiniSwitch.vue';
import { stepColour } from '~/components/atoms/stepColour';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { MAX_STRENGTH, MIN_STRENGTH, RECORD_BINS, type MapLayer } from '~/lib/gis/layers';
import { compact } from '~/lib/format';
import { RECORDING_STEPS } from '~/lib/richness/steps';

const props = defineProps<{ layer: MapLayer; title: string; isFirst: boolean; isLast: boolean; isOnly: boolean }>();
const emit = defineEmits<{ change: [change: Partial<MapLayer>]; move: [step: -1 | 1]; remove: [] }>();

const isOn = computed({ get: () => props.layer.isOn, set: (value: boolean) => emit('change', { isOn: value }) });
const strength = computed({
  get: () => props.layer.strength,
  set: (value: number) => emit('change', { strength: value }),
});

const { notWell, patchily, fairly, well } = RECORDING_STEPS;
const key = computed(() =>
  props.layer.subject.kind === 'records'
    ? {
        from: '1',
        to: compact(RECORD_BINS.at(-1)!),
        colours: [1, ...RECORD_BINS].map((_start, index) => `var(--ramp-${index + 1})`),
      }
    : { from: 'Not well', to: 'Well', colours: [notWell, patchily, fairly, well].map(stepColour) },
);
</script>

<template>
  <li class="grid gap-2 border-b border-border pt-2.5 pr-3 pb-3 pl-4">
    <div class="flex items-center gap-2.5">
      <MiniSwitch v-model="isOn" :label="`Show ${title}`" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm leading-5 font-medium">{{ title }}</span>
        <span class="block text-xs leading-4 text-subtle">{{
          layer.subject.kind === 'records' ? 'How many records' : 'How well recorded'
        }}</span>
      </span>
      <span class="flex">
        <button
          type="button"
          class="small-button"
          :aria-label="`Move ${title} up`"
          :disabled="isFirst"
          @click="emit('move', -1)"
        >
          <UiIcon name="chevron-up" size="1rem" />
        </button>
        <button
          type="button"
          class="small-button"
          :aria-label="`Move ${title} down`"
          :disabled="isLast"
          @click="emit('move', 1)"
        >
          <UiIcon name="chevron-down" size="1rem" />
        </button>
        <button
          type="button"
          class="small-button"
          :aria-label="`Remove ${title}`"
          :disabled="isOnly"
          @click="emit('remove')"
        >
          <UiIcon name="close" size="0.875rem" />
        </button>
      </span>
    </div>
    <template v-if="layer.isOn">
      <label class="flex items-center gap-2.5 text-xs text-muted">
        Fade
        <input
          v-model.number="strength"
          type="range"
          class="strength min-w-0 flex-1"
          :min="MIN_STRENGTH"
          :max="MAX_STRENGTH"
          :aria-label="`Strength of ${title}`"
        />
        <span class="w-9 text-right tabular-nums">{{ layer.strength }}%</span>
      </label>
      <div class="flex items-center gap-2 text-xs text-muted">
        {{ key.from }}
        <span class="flex flex-1 gap-0.5" aria-hidden="true">
          <span
            v-for="colour in key.colours"
            :key="colour"
            class="h-2 flex-1 rounded-[1px] shadow-[0_0_0_1px_var(--border)]"
            :style="{ background: colour }"
          ></span>
        </span>
        {{ key.to }}
      </div>
    </template>
  </li>
</template>

<style scoped>
.small-button {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: var(--radius);
  color: var(--text-subtle);
}
.small-button:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text);
}
.small-button:disabled {
  opacity: 0.35;
}
.strength {
  height: 1.125rem;
  accent-color: var(--accent);
}
@media (max-width: 767px), (pointer: coarse) {
  .small-button {
    width: 2.75rem;
    height: 2.75rem;
  }
  .strength {
    height: 2.75rem;
  }
}
</style>
