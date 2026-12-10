<script setup lang="ts">
/**
 * The map's settings, laid out as the filter groups are: basemap (phones only), theme, map, reading and search
 * settings, then the version. Shown in the rail's Settings flyout and the phone sheet's Map tab.
 */
import BuildInfo from '~/components/atoms/BuildInfo.vue';
import BasemapSwitcher from '~/components/organisms/settings/BasemapSwitcher.vue';
import HexOpacitySetting from '~/components/organisms/settings/HexOpacitySetting.vue';
import MapSettings from '~/components/organisms/settings/MapSettings.vue';
import OnboardingSettings from '~/components/organisms/settings/OnboardingSettings.vue';
import ReadingSettings from '~/components/organisms/settings/ReadingSettings.vue';
import SearchFitSetting from '~/components/organisms/settings/SearchFitSetting.vue';
import ThemePicker from '~/components/organisms/settings/ThemePicker.vue';
</script>

<template>
  <div class="space-y-[1.375rem] text-sm">
    <!-- From sm up the basemap pill sits on the map instead. -->
    <div class="sm:hidden">
      <p class="filter-label">Basemap</p>
      <BasemapSwitcher class="w-fit" />
    </div>
    <!-- The map page's header has no theme toggle, so the sheet holds it at every width. -->
    <div>
      <p class="filter-label">Theme</p>
      <ThemePicker />
    </div>
    <MapSettings />
    <HexOpacitySetting />
    <ReadingSettings in-settings />
    <SearchFitSetting />
    <OnboardingSettings />
    <BuildInfo />
  </div>
</template>
