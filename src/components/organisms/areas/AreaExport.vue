<script setup lang="ts">
/** Saves the areas: their figures as CSV for a spreadsheet, their outlines as GeoJSON for a GIS program. */
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { FilterLoad } from '~/composables/useFilterLoads';
import type { EqualDraw } from '~/lib/areas/compare';
import { areasCsv } from '~/lib/areas/csv';
import type { AreaSummary } from '~/lib/areas/data';
import { toGeoJson } from '~/lib/areas/geojson';
import { measureShape } from '~/lib/areas/model';
import { saveFile } from '~/lib/util/saveFile';
import { $areas } from '~/stores/areas';

const props = defineProps<{
  /** Each area's summary, in the areas' order. */
  summaries: readonly FilterLoad<AreaSummary>[];
  /** Species over the same number of records, where it has been worked out. */
  equal?: EqualDraw | null;
}>();

function saveFigures() {
  const figures = $areas.get().map(({ name, shape }, index) => ({
    name,
    size: measureShape(shape),
    summary: props.summaries[index]?.data ?? null,
  }));
  saveFile('taxonomap-areas.csv', areasCsv(figures, props.equal ?? null), 'text/csv');
}

function saveOutlines() {
  saveFile('taxonomap-areas.geojson', JSON.stringify(toGeoJson($areas.get())), 'application/geo+json');
}
</script>

<template>
  <div class="flex flex-wrap gap-2 text-[0.8125rem]">
    <button
      type="button"
      class="row-action"
      :disabled="summaries.some((summary) => !summary.data && !summary.error)"
      @click="saveFigures"
    >
      <UiIcon name="download" />Figures (CSV)
    </button>
    <button type="button" class="row-action" @click="saveOutlines"><UiIcon name="download" />Outlines (GeoJSON)</button>
  </div>
</template>
