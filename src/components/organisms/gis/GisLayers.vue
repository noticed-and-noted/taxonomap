<script setup lang="ts">
/** What the layers panel (a sheet on phones) lists: the dots, the map's layers, the coastline and place names, and what is drawn. */
import { useStore } from '@nanostores/vue';
import MiniSwitch from '~/components/atoms/MiniSwitch.vue';
import { layerTitle } from '~/lib/gis/layerNames';
import { subjectName, withLayer, withLayerMoved } from '~/lib/gis/layers';
import type { GroupCatalogue } from '~/lib/richness/catalogue';
import { $areTownsShown, $isCoastShown, $layers } from '~/stores/gis';
import GisDotsRow from './GisDotsRow.vue';
import GisItems from './GisItems.vue';
import GisLayerRow from './GisLayerRow.vue';

defineProps<{ catalogue: GroupCatalogue | undefined }>();
const emit = defineEmits<{ openFile: [] }>();

const layers = useStore($layers);
const isCoastShown = useStore($isCoastShown);
const areTownsShown = useStore($areTownsShown);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain text-sm">
    <GisDotsRow />
    <ul aria-label="Map layers, the top one first">
      <GisLayerRow
        v-for="(layer, index) in layers"
        :key="subjectName(layer.subject)"
        :layer="layer"
        :title="layerTitle(catalogue, layer.subject)"
        :is-first="index === 0"
        :is-last="index === layers.length - 1"
        :is-only="layers.length === 1"
        @change="$layers.set(withLayer(layers, index, $event))"
        @move="$layers.set(withLayerMoved(layers, index, $event))"
        @remove="$layers.set(layers.filter((other) => other !== layer))"
      />
    </ul>
    <div class="border-b border-border px-4 py-1.5">
      <div class="extra">
        <MiniSwitch
          :model-value="isCoastShown"
          label="Show the coastline"
          @update:model-value="$isCoastShown.set($event)"
        />
        Coastline
      </div>
      <div class="extra">
        <MiniSwitch
          :model-value="areTownsShown"
          label="Show place names"
          @update:model-value="$areTownsShown.set($event)"
        />
        Place names
      </div>
    </div>
    <GisItems @open-file="emit('openFile')" />
    <p class="mt-auto border-t border-border px-4 pt-2.5 pb-3 text-xs leading-relaxed text-subtle">
      Outlines are sent to GBIF to count records, and kept in the page address so you can share them.
    </p>
  </div>
</template>

<style scoped>
.extra {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  min-height: 2.125rem;
}
@media (max-width: 767px), (pointer: coarse) {
  .extra {
    min-height: 2.75rem;
  }
}
</style>
