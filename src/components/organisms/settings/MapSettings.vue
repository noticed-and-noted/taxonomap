<script setup lang="ts">
/**
 * Map settings: the density ramp, each option a filter key holding its swatch strip and name. The default and the
 * colour-blind safe ramps come first; four show until the rest are asked for (or one of them is in use).
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, useId } from 'vue';
import { RAMPS, type RampId } from '~/lib/ramp';
import { $ramp, setRamp } from '~/stores/ramp';

const FIRST_SHOWN = 4;

const ORDERED_RAMPS = [
  RAMPS[0]!,
  ...RAMPS.slice(1).filter((ramp) => 'colourBlindSafe' in ramp),
  ...RAMPS.slice(1).filter((ramp) => !('colourBlindSafe' in ramp)),
];

const current = useStore($ramp);
const isEveryRampShown = ref(false);
const shownRamps = computed(() => {
  const isCurrentHidden = ORDERED_RAMPS.slice(FIRST_SHOWN).some((ramp) => ramp.id === current.value);
  return isEveryRampShown.value || isCurrentHidden ? ORDERED_RAMPS : ORDERED_RAMPS.slice(0, FIRST_SHOWN);
});
// Unique per instance: the rail flyout and the phone sheet can both render one.
const group = `ramp-${useId()}`;
</script>

<template>
  <div class="px-2 py-2" role="radiogroup" :aria-labelledby="`${group}-title`">
    <p class="title">
      <span :id="`${group}-title`">Map colours</span><span class="text-xs text-subtle">Colour-blind safe first</span>
    </p>
    <div class="grid grid-cols-2 gap-1.5">
      <label v-for="ramp in shownRamps" :key="ramp.id" class="filter-key ramp-option">
        <input
          type="radio"
          :name="group"
          class="sr-only"
          :aria-label="`${ramp.name}: ${ramp.note}`"
          :value="ramp.id"
          :checked="current === ramp.id"
          @change="setRamp(ramp.id as RampId)"
        />
        <span class="flex h-2 w-full overflow-hidden rounded-sm" aria-hidden="true">
          <span
            v-for="colour in ramp.colors.slice(1)"
            :key="colour"
            class="flex-1"
            :style="{ background: colour }"
          ></span>
        </span>
        <span class="truncate">{{ ramp.name }}</span>
      </label>
      <button
        v-if="shownRamps.length < ORDERED_RAMPS.length"
        type="button"
        class="filter-key col-span-2"
        @click="isEveryRampShown = true"
      >
        {{ ORDERED_RAMPS.length - shownRamps.length }} more ramps
      </button>
    </div>
  </div>
</template>

<style scoped>
.title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 0.8125rem;
}

/*
 * Positioned so the visually hidden radio sits inside its option: focusing it
 * then scrolls only the list, not the page.
 */
.ramp-option {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
  padding: 0.5rem;
}

/* A filter key is a button, which reads pressed from aria-pressed; this one is a radio's label. */
.ramp-option:has(:checked) {
  color: var(--text);
  background: var(--accent-soft);
}

.ramp-option:has(:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
</style>
