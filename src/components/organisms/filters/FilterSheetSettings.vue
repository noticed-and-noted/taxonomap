<script setup lang="ts">
/**
 * The map's settings in sections, as macOS settings are: Appearance (basemap on phones, full screen and hiding the controls, theme, text size, map colours,
 * opacity and render scale), Reading, Search and Getting started. Shown in the rail's Settings flyout, whose foot
 * carries the version, and the phone sheet's Map tab, which lists it last. Dots has its own.
 */
import { useStore } from '@nanostores/vue';
import { useId } from 'vue';
import BuildInfo from '~/components/atoms/BuildInfo.vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import DotSettings from '~/components/organisms/dots/DotSettings.vue';
import BasemapSwitcher from '~/components/organisms/settings/BasemapSwitcher.vue';
import HexOpacitySetting from '~/components/organisms/settings/HexOpacitySetting.vue';
import MapSettings from '~/components/organisms/settings/MapSettings.vue';
import MapViewSetting from '~/components/organisms/settings/MapViewSetting.vue';
import OnboardingSettings from '~/components/organisms/settings/OnboardingSettings.vue';
import ReadingToggles from '~/components/organisms/settings/ReadingToggles.vue';
import RenderScaleSetting from '~/components/organisms/settings/RenderScaleSetting.vue';
import SearchFitSetting from '~/components/organisms/settings/SearchFitSetting.vue';
import TextSizeSetting from '~/components/organisms/settings/TextSizeSetting.vue';
import ThemePicker from '~/components/organisms/settings/ThemePicker.vue';
import { $dotsDrawMap } from '~/stores/dots';

defineProps<{ isVersionInFoot?: boolean }>();

const isDots = useStore($dotsDrawMap);

// Unique per instance: the rail flyout and the phone sheet can both render the sections.
const uniqueId = useId();
</script>

<template>
  <div v-if="isDots">
    <DotSettings />
    <BuildInfo v-if="!isVersionInFoot" class="pt-4" />
  </div>
  <div v-else class="settings text-sm">
    <section :aria-labelledby="`${uniqueId}-appearance`">
      <ListSection :id="`${uniqueId}-appearance`" title="Appearance" heading-tag="h3" />
      <!-- From sm up the basemap pill sits on the map instead. -->
      <div class="sm:hidden">
        <FieldRow label="Basemap"><BasemapSwitcher /></FieldRow>
      </div>
      <MapViewSetting />
      <!-- Phones have no theme toggle in the header, so Settings holds it, at every width. -->
      <FieldRow label="Theme"><ThemePicker /></FieldRow>
      <TextSizeSetting />
      <MapSettings />
      <HexOpacitySetting />
      <RenderScaleSetting />
    </section>
    <section :aria-labelledby="`${uniqueId}-reading`">
      <ListSection :id="`${uniqueId}-reading`" title="Reading" heading-tag="h3" />
      <div class="px-2"><ReadingToggles /></div>
    </section>
    <section :aria-labelledby="`${uniqueId}-search`">
      <ListSection :id="`${uniqueId}-search`" title="Search" heading-tag="h3" />
      <div class="px-2"><SearchFitSetting /></div>
    </section>
    <section :aria-labelledby="`${uniqueId}-start`">
      <ListSection :id="`${uniqueId}-start`" title="Getting started" heading-tag="h3" />
      <OnboardingSettings />
    </section>
    <BuildInfo v-if="!isVersionInFoot" class="px-2 pt-4" />
  </div>
</template>

<style scoped>
/* Rows reach into the body's padding, as a window's list rows do. */
.settings {
  margin-inline: -0.5rem;
}
</style>
