<script setup lang="ts">
/** The layer of dots, over the hexagons: its switch and, while it is on, which records it shows, how strongly and its key. */
import { useStore } from '@nanostores/vue';
import { computed, useId } from 'vue';
import MiniSwitch from '~/components/atoms/MiniSwitch.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { MAX_STRENGTH, MIN_STRENGTH } from '~/lib/gis/layers';
import { dotLabels, dotOpacities, showsEveryPlace } from '~/lib/map/dotScale';
import { DOT_SETS } from '~/stores/dot-choice';
import { $dotInk, $dotSet, $dotsState, $dotTileZoom } from '~/stores/dots';
import { $dotsLayer, changeDots } from '~/stores/gis';
import { $canShowHdr, $hdr, $hdrDraws } from '~/stores/hdr';

const groupId = useId();
const layer = useStore($dotsLayer);
const shownSet = useStore($dotSet);
const state = useStore($dotsState);
const tileZoom = useStore($dotTileZoom);
const ink = useStore($dotInk);
const canShowHdr = useStore($canShowHdr);
const isHdr = useStore($hdr);
const hdrDraws = useStore($hdrDraws);

const isOn = computed({ get: () => layer.value.isOn, set: (value: boolean) => changeDots({ isOn: value }) });
const set = computed({ get: () => layer.value.set, set: (value: string) => changeDots({ set: value }) });
const strength = computed({
  get: () => layer.value.strength,
  set: (value: number) => changeDots({ strength: value }),
});

const labels = computed(() => dotLabels(tileZoom.value, state.value.totals?.share ?? 1));
/** Single places, and the light of the HDR mode, take the ramp's colours whatever is under them. */
const isPlain = computed(() => ink.value.isPlain && !hdrDraws.value && !showsEveryPlace(tileZoom.value));
const swatches = computed(() =>
  dotOpacities(tileZoom.value).map((opacity, index) => ({
    background: isPlain.value ? 'var(--text)' : `var(--ramp-${index + 1})`,
    opacity,
  })),
);
</script>

<template>
  <section class="grid gap-2 border-b border-border pt-2.5 pr-3 pb-3 pl-4" aria-label="Dots">
    <div class="flex items-center gap-2.5">
      <MiniSwitch v-model="isOn" label="Show every place" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm leading-5 font-medium">Every place</span>
        <span class="block text-xs leading-4 text-subtle">A dot wherever there are records</span>
      </span>
    </div>
    <template v-if="isOn">
      <div class="flex items-center gap-2.5 text-xs text-muted">
        <label :for="groupId">Show</label>
        <span class="relative min-w-0 flex-1">
          <select :id="groupId" v-model="set" class="group-select">
            <option v-for="{ name, label } in DOT_SETS" :key="name" :value="name">{{ label }}</option>
          </select>
          <UiIcon name="chevron-down" size="1rem" class="group-chevron" />
        </span>
      </div>
      <label class="flex items-center gap-2.5 text-xs text-muted">
        Fade
        <input
          v-model.number="strength"
          type="range"
          class="strength min-w-0 flex-1"
          :min="MIN_STRENGTH"
          :max="MAX_STRENGTH"
          aria-label="Strength of the dots"
        />
        <span class="w-9 text-right tabular-nums">{{ layer.strength }}%</span>
      </label>
      <p v-if="shownSet === null" class="text-xs leading-relaxed text-muted">There are no dots for this group yet.</p>
      <div v-else data-testid="gis-dots-key" class="grid gap-1 text-xs text-muted">
        Records per dot
        <span class="flex gap-0.5" aria-hidden="true">
          <span
            v-for="(swatch, index) in swatches"
            :key="index"
            class="h-2 flex-1 overflow-hidden rounded-[1px] shadow-[0_0_0_1px_var(--border)]"
          >
            <span class="block h-full" :style="swatch"></span>
          </span>
        </span>
        <span class="flex gap-0.5 text-[0.6875rem] text-subtle tabular-nums">
          <span v-for="label in labels" :key="label" class="flex-1">{{ label }}</span>
        </span>
        <p v-if="!showsEveryPlace(tileZoom)" class="leading-relaxed text-subtle">
          Zoom in to pick one place, and for records rounded to 1 km or more.
        </p>
      </div>
      <div v-if="canShowHdr" class="flex min-h-8 items-center gap-2.5 text-xs text-muted">
        <MiniSwitch :model-value="isHdr" label="HDR mode" @update:model-value="$hdr.set($event)" />
        HDR mode, in the dark theme
      </div>
    </template>
  </section>
</template>

<style scoped>
.group-select {
  width: 100%;
  height: 2rem;
  padding: 0 2rem 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  appearance: none;
  background: var(--surface);
  color: var(--text);
  font-size: 0.8125rem;
}
.group-select:hover {
  border-color: var(--border-strong);
}
.group-chevron {
  position: absolute;
  top: 50%;
  right: 0.5rem;
  translate: 0 -50%;
  pointer-events: none;
}
.strength {
  height: 1.125rem;
  accent-color: var(--accent);
}
@media (max-width: 767px), (pointer: coarse) {
  .group-select,
  .strength {
    height: 2.75rem;
  }
}
</style>
