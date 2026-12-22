<script setup lang="ts">
/** Reading settings switched on or off: italics, spacing and motion. Each applies to the whole page at once. */
import { useStore } from '@nanostores/vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { $reading, setReading, type ReadingPrefs } from '~/stores/reading';

type ToggleKey = Exclude<keyof ReadingPrefs, 'textSize' | 'renderScale'>;

const TOGGLES: { key: ToggleKey; label: string; hint: string }[] = [
  { key: 'noItalics', label: 'No italics', hint: 'Scientific names and quotes stay upright' },
  { key: 'wideSpacing', label: 'Wider spacing', hint: 'More room between lines, letters and words' },
  { key: 'reduceMotion', label: 'Reduce motion', hint: 'No animations or map flights' },
];

const reading = useStore($reading);
</script>

<template>
  <div>
    <ToggleSwitch
      v-for="toggle in TOGGLES"
      :key="toggle.key"
      :label="toggle.label"
      :detail="toggle.hint"
      :model-value="reading[toggle.key]"
      @update:model-value="(isOn) => setReading({ [toggle.key]: isOn })"
    />
  </div>
</template>
