<script setup lang="ts">
/**
 * The ways to add an area: draw it with one of three tools, take the map's view, or open a GeoJSON file. It emits
 * `added` with anything the viewer should know about what was added, such as an outline simplified.
 */
import { useStore } from '@nanostores/vue';
import { ref } from 'vue';
import ListRow from '~/components/atoms/ListRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import type { IconName } from '~/components/atoms/UiIcon.vue';
import IconTile from '~/components/molecules/IconTile.vue';
import { rectangleCorners, type DrawTool } from '~/lib/areas/draft';
import { AreaImportError, fromGeoJson } from '~/lib/areas/geojson';
import { MAX_AREAS, PROBLEM_TEXT, ringOf } from '~/lib/areas/model';
import { boundsOf } from '~/lib/map/recordFit';
import { $areas, $draft, addAreas, addShape, cancelDraft, startDraft } from '~/stores/areas';
import { $flyTo, $mapBounds } from '~/stores/map-messages';

const emit = defineEmits<{ added: [notes: string[]] }>();

const TOOLS: readonly { tool: DrawTool; icon: IconName; title: string; detail: string }[] = [
  { tool: 'polygon', icon: 'polygon', title: 'Draw a shape', detail: 'Corner by corner on the map' },
  { tool: 'rectangle', icon: 'rectangle', title: 'Draw a rectangle', detail: 'Two opposite corners' },
  { tool: 'circle', icon: 'circle', title: 'Draw a circle', detail: 'Its centre, then its edge' },
];

/** The largest file read: far more than any outline needs, and small enough not to stall the page. */
const MAX_FILE_BYTES = 10_000_000;

const draft = useStore($draft);
const problem = ref('');
const fileInput = ref<HTMLInputElement>();

/** Starts a tool; picking the one in hand puts it down. */
function pick(tool: DrawTool) {
  problem.value = '';
  if (draft.value?.tool === tool) cancelDraft();
  else startDraft(tool);
}

/** Adds what the map shows as an area. */
function addView() {
  cancelDraft();
  const [west, south, east, north] = $mapBounds.get() ?? [0, 0, 0, 0];
  const found = addShape({ kind: 'polygon', corners: rectangleCorners([west, south], [east, north]) });
  problem.value = found ? PROBLEM_TEXT[found] : '';
  if (!found) emit('added', []);
}

/** Adds the areas in the chosen file and shows them all. */
async function openFile() {
  cancelDraft();
  const input = fileInput.value;
  const file = input?.files?.[0];
  if (!input || !file) return;
  problem.value = file.size > MAX_FILE_BYTES ? 'That file is too large. Keep it under 10 MB.' : '';
  if (!problem.value) await readFile(file);
  // Choosing the same file again should read it again.
  input.value = '';
}

async function readFile(file: File) {
  try {
    const { areas, notes } = fromGeoJson(await file.text(), $areas.get());
    addAreas(areas);
    $flyTo.set({ kind: 'bounds', bbox: boundsOf(areas.flatMap((area) => ringOf(area.shape))) });
    emit('added', notes);
  } catch (failure) {
    const isExplained = failure instanceof AreaImportError;
    problem.value = isExplained ? failure.message : 'That file could not be read.';
  }
}
</script>

<template>
  <section class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4" aria-label="Add an area">
    <ListSection title="Draw on the map" heading-tag="h3" class="mt-2" />
    <ListRow
      v-for="{ tool, icon, title, detail } in TOOLS"
      :key="tool"
      :is-selected="draft?.tool === tool"
      :aria-pressed="draft?.tool === tool"
      @click="pick(tool)"
    >
      <template #leading><IconTile :icon="icon" :is-accent="draft?.tool === tool" /></template>
      {{ title }}
      <template #subtitle>{{ detail }}</template>
    </ListRow>

    <ListSection title="Or start from" heading-tag="h3" class="mt-3" />
    <ListRow @click="addView">
      <template #leading><IconTile icon="viewport" /></template>
      The map’s view
      <template #subtitle>Everything on screen now</template>
    </ListRow>
    <ListRow @click="fileInput?.click()">
      <template #leading><IconTile icon="upload" /></template>
      A GeoJSON file
      <template #subtitle>Polygons from QGIS or another map</template>
    </ListRow>
    <input
      ref="fileInput"
      type="file"
      accept=".geojson,.json,application/geo+json,application/json"
      class="hidden"
      aria-label="GeoJSON file"
      @change="openFile"
    />
    <p class="px-2 text-[0.8125rem] text-danger" role="alert">{{ problem }}</p>

    <ListSection title="What happens to your areas" heading-tag="h3" class="mt-3" />
    <p class="px-2 text-[0.8125rem] leading-relaxed text-muted">
      Outlines are sent to GBIF as search areas, and kept in the page address so you can share the view. Files are read
      in your browser and not uploaded. You can have up to {{ MAX_AREAS }} areas at once.
    </p>
  </section>
</template>
