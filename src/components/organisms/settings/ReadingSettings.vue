<script setup lang="ts">
/**
 * Reading and display settings for the welcome card: text size, italics, spacing, motion, the map's render scale and
 * its colours. Changes apply to the whole page at once; the preview card shows them on a sample. Settings lists the
 * same parts in its own sections.
 */
import { useStore } from '@nanostores/vue';
import { useId } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { RAMPS, type RampId } from '~/lib/ramp';
import { $ramp, setRamp } from '~/stores/ramp';
import ReadingToggles from './ReadingToggles.vue';
import RenderScaleSetting from './RenderScaleSetting.vue';
import TextSizeSetting from './TextSizeSetting.vue';

const RAMP_GROUPS = [
  { label: 'Colour-blind safe', ramps: RAMPS.filter((ramp) => 'colourBlindSafe' in ramp) },
  { label: 'Other', ramps: RAMPS.filter((ramp) => !('colourBlindSafe' in ramp)) },
];

/** The map bins use stops 1–7. */
const PREVIEW_STOPS = [1, 2, 3, 4, 5, 6, 7];

const ramp = useStore($ramp);
const id = useId();
</script>

<template>
  <div class="flex min-h-0 flex-col @container">
    <div class="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-4 @lg:grid-cols-2 @lg:grid-rows-1">
      <!-- Scrolls on its own in a short card, so the preview above stays in view. -->
      <div class="fade-list fade-scroll -mx-2 overflow-y-auto overscroll-contain">
        <TextSizeSetting />
        <div class="px-2"><ReadingToggles /></div>
        <RenderScaleSetting />
        <div class="px-2 pt-2">
          <label :for="`${id}-ramp`" class="filter-label">Map colours</label>
          <div class="relative">
            <select
              :id="`${id}-ramp`"
              class="ramp-select"
              :value="ramp"
              @change="setRamp(($event.target as HTMLSelectElement).value as RampId)"
            >
              <optgroup v-for="group in RAMP_GROUPS" :key="group.label" :label="group.label">
                <option v-for="option in group.ramps" :key="option.id" :value="option.id">{{ option.name }}</option>
              </optgroup>
            </select>
            <UiIcon name="chevron-down" class="ramp-chevron" />
          </div>
        </div>
      </div>

      <figure class="order-first self-start rounded-lg @lg:order-none border border-border bg-bg p-3">
        <figcaption class="mb-2 text-xs text-subtle">Preview</figcaption>
        <p class="font-display text-lg">Red fox</p>
        <p class="sci-name text-sm text-muted">Vulpes vulpes</p>
        <p class="mt-2 text-sm">Found across the northern hemisphere, from Arctic tundra to city centres.</p>
        <span class="mt-3 flex h-3 overflow-hidden rounded-sm" aria-hidden="true">
          <span
            v-for="stop in PREVIEW_STOPS"
            :key="stop"
            class="flex-1"
            :style="{ background: `var(--ramp-${stop})` }"
          ></span>
        </span>
        <span class="mt-1 flex justify-between text-xs text-subtle" aria-hidden="true">
          <span>Fewer records</span><span>More</span>
        </span>
      </figure>
    </div>
  </div>
</template>

<style scoped>
.ramp-select {
  width: 100%;
  height: 2.75rem;
  padding: 0 2.25rem 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.875rem;

  /* The native arrow ignores padding in Safari, so it is drawn by .ramp-chevron instead. */
  appearance: none;
}

.ramp-chevron {
  position: absolute;
  top: 50%;
  right: 0.75rem;
  translate: 0 -50%;
  color: var(--text-muted);
  pointer-events: none;
}

.ramp-select:hover {
  border-color: var(--border-strong);
}

@media (min-width: 640px) {
  .ramp-select {
    height: 2.25rem;
  }
}
</style>
