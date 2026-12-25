<script setup lang="ts">
/**
 * GIS mode (`?gis=1`): the map's layers on the left, tools in the header, and on the right the figures for what is
 * selected: hexagons picked, an area or line drawn, or else everything in view. On phones the tools are a column of
 * icons, and the layers and figures share a sheet.
 */
import { useStore } from '@nanostores/vue';
import { onMounted, shallowRef, useTemplateRef } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import BottomSheet from '~/components/molecules/BottomSheet.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import { useGisKeys } from '~/composables/useGisKeys';
import { useMediaQuery } from '~/composables/useMediaQuery';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import { $gisSheet, $isLayersPanelOpen, $isTableOpen } from '~/stores/gis';
import { addFile } from '~/stores/gis-actions';
import GisAddLayer from './GisAddLayer.vue';
import GisDetails from './GisDetails.vue';
import GisHint from './GisHint.vue';
import GisLayers from './GisLayers.vue';
import GisScale from './GisScale.vue';
import GisToolbar from './GisToolbar.vue';

/** Narrower than this, both panels would leave too little map. */
const NARROW_QUERY = '(max-width: 1099.98px)';

const hasSheets = useMediaQuery(SHEET_QUERY);
const isLayersPanelOpen = useStore($isLayersPanelOpen);
const isTableOpen = useStore($isTableOpen);
const sheet = useStore($gisSheet);

const catalogue = shallowRef<GroupCatalogue>();
onMounted(async () => {
  if (window.matchMedia(NARROW_QUERY).matches) $isLayersPanelOpen.set(false);
  // Without it the layers keep their scientific names and none can be added; the hint offers to try the maps again.
  catalogue.value = await loadCatalogue().catch(() => undefined);
});

const fileInput = useTemplateRef<HTMLInputElement>('fileInput');
const openFile = () => fileInput.value!.click();

async function readChosenFile() {
  const input = fileInput.value!;
  const file = input.files?.[0];
  if (file) await addFile(file);
  // Choosing the same file again should read it again.
  input.value = '';
}

/** Opens the layers, closing the table, whose place they take. */
function showLayers() {
  $isTableOpen.set(false);
  $isLayersPanelOpen.set(true);
}

useGisKeys();
</script>

<template>
  <div class="gis-explorer pointer-events-none absolute inset-0">
    <GisToolbar v-if="hasSheets" is-column @open-file="openFile" />
    <Teleport v-else defer to="#header-tools"><GisToolbar @open-file="openFile" /></Teleport>

    <template v-if="!hasSheets">
      <section
        v-if="isLayersPanelOpen && !isTableOpen"
        class="layers-panel pointer-events-auto absolute top-3 bottom-3 left-(--edge-left) flex w-80 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-panel"
        aria-label="Layers"
      >
        <WindowHeader title="Layers">
          <template #actions>
            <GisAddLayer :catalogue="catalogue" />
            <QuietIconButton icon="chevron-left" label="Hide the layers" @click="$isLayersPanelOpen.set(false)" />
          </template>
        </WindowHeader>
        <GisLayers :catalogue="catalogue" @open-file="openFile" />
      </section>
      <button
        v-else
        type="button"
        class="pointer-events-auto absolute top-3 left-(--edge-left) flex h-11 items-center gap-2 rounded-md border border-border bg-surface px-3.5 text-[0.8125rem] text-muted shadow-panel hover:text-text"
        @click="showLayers"
      >
        <UiIcon name="layers" size="1.125rem" />Layers
      </button>
      <GisScale />
    </template>
    <GisHint />

    <div class="pointer-events-auto">
      <GisDetails :catalogue="catalogue" :is-sheet="hasSheets" :is-open="sheet === 'details'" />
      <BottomSheet v-if="hasSheets" title="Layers" flush :open="sheet === 'layers'" @close="$gisSheet.set('details')">
        <template #actions>
          <GisAddLayer :catalogue="catalogue" />
          <QuietIconButton icon="close" label="Close the layers" @click="$gisSheet.set('details')" />
        </template>
        <GisLayers :catalogue="catalogue" @open-file="openFile" />
      </BottomSheet>
    </div>
    <input
      ref="fileInput"
      type="file"
      accept=".geojson,.json,application/geo+json,application/json"
      class="hidden"
      aria-label="GeoJSON file"
      @change="readChosenFile"
    />
  </div>
</template>

<!-- Shared by the panel's tabs, and with the page round the mode, so not scoped. -->
<style>
.gis-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.625rem;
  min-height: 1.25rem;
  margin-bottom: 0.625rem;
  padding: 0 1rem;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  font-weight: 500;
}
.gis-link {
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 400;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}
.gis-link:hover {
  color: var(--text);
}
.gis-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 2.125rem;
  padding: 0 1rem;
  font-size: 0.8125rem;
  text-align: left;
}
.gis-row > svg {
  color: var(--text-subtle);
}
.gis-row:hover {
  background: var(--surface-2);
}
.gis-row[aria-pressed='true'] {
  background: var(--accent-soft);
  box-shadow: inset 2px 0 var(--accent);
}
.gis-row:focus-visible {
  outline-offset: -2px;
}
@media (max-width: 767px), (pointer: coarse) {
  .gis-row {
    min-height: 2.75rem;
  }
}

/* How much of the map the panels cover at each side, for what floats between them. */
.app-shell:has(.gis-explorer) {
  --gis-left: calc(var(--edge-left) - 0.75rem);
  --gis-right: 0px;
}
.app-shell:has(.layers-panel) {
  --gis-left: calc(var(--edge-left) + 20rem);
}
.app-shell:has(.gis-details) {
  --panel-width: 23.25rem;
  --gis-right: calc(var(--edge-right) + var(--panel-width));
}
.app-shell:has(.gis-details.is-table) {
  --panel-width: min(42.75rem, 100vw - var(--edge-left) - var(--edge-right));
}
</style>
