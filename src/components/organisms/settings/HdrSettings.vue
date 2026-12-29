<script setup lang="ts">
/** The HDR mode's own settings, shown while it is on: how strong its light is, and each effect on or off. */
import { computed } from 'vue';
import { useStore } from '@nanostores/vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import SliderRow from '~/components/molecules/SliderRow.vue';
import { $hdrLook, HDR_RANGES, setHdrLook, type HdrSwitch } from '~/stores/hdr-look';
import { $reading } from '~/stores/reading';

interface HdrToggle {
  key: HdrSwitch;
  label: string;
  hint: string;
  /** Left still where the viewer asks for less motion. */
  isMotion?: boolean;
}

const TOGGLES: HdrToggle[] = [
  {
    key: 'isFullRange',
    label: 'Full range',
    hint: 'From a faint glimmer for one record to the brightest your screen goes',
  },
  { key: 'isNight', label: 'Black background', hint: 'Near-black land and sea, with faint coastlines' },
  { key: 'hasNames', label: 'Place names', hint: 'Countries, cities and seas named on the map' },
  { key: 'hasClearNames', label: 'Names over the light', hint: 'Dimmed place names, drawn on top of the dots' },
  { key: 'hasHeat', label: 'Colour with heat', hint: 'From green through gold to white, in place of the map colours' },
  { key: 'hasGroupColours', label: 'Group colours', hint: 'A group picked under What glows in a colour of its own' },
  { key: 'hasBloom', label: 'Bloom', hint: 'Bright places spill soft light around them' },
  { key: 'hasFlares', label: 'Star flares', hint: 'Small streaks on the very busiest places' },
  { key: 'hasAtmosphere', label: 'Atmosphere', hint: 'A thin glow round the edge of the globe' },
  { key: 'hasTwinkle', label: 'Twinkle', hint: 'A slow, faint shimmer', isMotion: true },
  { key: 'hasTrails', label: 'Light trails', hint: 'Dots leave a brief streak as the map moves', isMotion: true },
];

const look = useStore($hdrLook);
const reading = useStore($reading);

/** Where names are drawn is no choice with none shown. */
const toggles = computed(() => TOGGLES.filter(({ key }) => key !== 'hasClearNames' || look.value.hasNames));

const hintOf = ({ hint, isMotion }: HdrToggle) =>
  isMotion && reading.value.reduceMotion ? `${hint}. Still while Reduce motion is on` : hint;
</script>

<template>
  <div class="border-l border-border pl-3" role="group" aria-label="HDR mode">
    <SliderRow
      label="Strength"
      :min="HDR_RANGES.strength.min"
      :max="HDR_RANGES.strength.max"
      :model-value="look.strength"
      @update:model-value="(strength) => setHdrLook({ strength })"
    />
    <SliderRow
      v-if="look.hasBloom"
      label="Spread"
      hint="How far the bloom reaches"
      :min="HDR_RANGES.spread.min"
      :max="HDR_RANGES.spread.max"
      :model-value="look.spread"
      @update:model-value="(spread) => setHdrLook({ spread })"
    />
    <ToggleSwitch
      v-for="toggle in toggles"
      :key="toggle.key"
      :label="toggle.label"
      :detail="hintOf(toggle)"
      :model-value="look[toggle.key]"
      @update:model-value="(isOn) => setHdrLook({ [toggle.key]: isOn })"
    />
  </div>
</template>
