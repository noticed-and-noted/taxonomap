<script setup lang="ts">
/** Map settings: the density ramp, each option a filter key holding its swatch strip and name. */
import { useStore } from '@nanostores/vue';
import { useId } from 'vue';
import { RAMPS, type RampId } from '~/lib/ramp';
import { $ramp, setRamp } from '~/stores/ramp';

const current = useStore($ramp);
// Unique per instance: the rail flyout and the phone sheet can both render one.
const group = `ramp-${useId()}`;
</script>

<template>
  <div role="radiogroup" :aria-labelledby="`${group}-title`" :aria-describedby="`${group}-hint`">
    <p :id="`${group}-title`" class="filter-label">Map colours</p>
    <div class="grid grid-cols-2 gap-1.5">
      <label v-for="ramp in RAMPS" :key="ramp.id" class="filter-key ramp-option">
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
    </div>
    <p :id="`${group}-hint`" class="filter-hint">How the hexagons are shaded by record count.</p>
  </div>
</template>

<style scoped>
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
