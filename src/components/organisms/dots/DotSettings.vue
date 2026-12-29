<script setup lang="ts">
/** Dots' settings: its light and place names, then the page's own text size and reading settings folded away. */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import SliderRow from '~/components/molecules/SliderRow.vue';
import MapViewSetting from '~/components/organisms/settings/MapViewSetting.vue';
import ReadingToggles from '~/components/organisms/settings/ReadingToggles.vue';
import RenderScaleSetting from '~/components/organisms/settings/RenderScaleSetting.vue';
import TextSizeSetting from '~/components/organisms/settings/TextSizeSetting.vue';
import ThemePicker from '~/components/organisms/settings/ThemePicker.vue';
import { currentTheme } from '~/lib/theme';
import { $dotLook, DOT_LOOK_RANGES, setDotLook } from '~/stores/dot-look';
import { $canShowHdr, $glowDraws } from '~/stores/hdr';

const SLIDER_STEP = 0.01;

const look = useStore($dotLook);
const canShowHdr = useStore($canShowHdr);
const isGlowing = useStore($glowDraws);

const theme = ref(currentTheme());
const readTheme = () => (theme.value = currentTheme());
onMounted(() => document.addEventListener('themechange', readTheme));
onBeforeUnmount(() => document.removeEventListener('themechange', readTheme));

/** Why there is no light to set, or null when there is. */
const noLightReason = computed(() => {
  if (theme.value === 'light') return 'HDR, bloom and brightness need the dark theme.';
  return isGlowing.value ? null : 'This browser can’t draw the glow, so the dots are plain.';
});
const hdrDetail = computed(() =>
  canShowHdr.value ? 'Brighter than white, on this screen' : 'This screen stops at white',
);
</script>

<template>
  <div class="settings pt-2 text-sm">
    <p v-if="noLightReason" class="px-2 py-2 text-muted">{{ noLightReason }}</p>
    <template v-else>
      <div class="px-2">
        <ToggleSwitch
          label="HDR"
          :detail="hdrDetail"
          :disabled="!canShowHdr"
          :model-value="look.isHdr && canShowHdr"
          @update:model-value="(isHdr) => setDotLook({ isHdr })"
        />
      </div>
      <SliderRow
        label="Bloom"
        hint="How far the glow spreads. 0% turns it off."
        v-bind="DOT_LOOK_RANGES.bloom"
        :step="SLIDER_STEP"
        :model-value="look.bloom"
        @update:model-value="(bloom) => setDotLook({ bloom })"
      />
      <SliderRow
        label="Brightness"
        hint="Lower it in a dark room."
        v-bind="DOT_LOOK_RANGES.brightness"
        :step="SLIDER_STEP"
        :model-value="look.brightness"
        @update:model-value="(brightness) => setDotLook({ brightness })"
      />
    </template>
    <div class="px-2">
      <ToggleSwitch
        label="Place names"
        :model-value="look.hasNames"
        @update:model-value="(hasNames) => setDotLook({ hasNames })"
      />
    </div>
    <details class="more">
      <summary>Text size and reading</summary>
      <FieldRow label="Theme"><ThemePicker /></FieldRow>
      <TextSizeSetting />
      <MapViewSetting />
      <div class="px-2"><ReadingToggles /></div>
      <RenderScaleSetting />
    </details>
  </div>
</template>

<style scoped>
/* Rows reach into the body's padding, as a window's list rows do. */
.settings {
  margin-inline: -0.5rem;
}
.more {
  margin-top: 0.5rem;
  border-top: 1px solid var(--border);
}
.more summary {
  min-height: 2.75rem;
  padding: 0.75rem 0.5rem;
  font-size: 0.8125rem;
  cursor: pointer;
}
</style>
