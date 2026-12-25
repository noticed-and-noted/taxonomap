<script setup lang="ts">
/**
 * GIS mode's tools: pick hexagons, draw an area, measure a line, undo, and export. On wide screens a bar in the
 * header, each with its key; on phones a column of icons at the right, with the layers.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref } from 'vue';
import UiIcon, { type IconName } from '~/components/atoms/UiIcon.vue';
import { useDismiss } from '~/composables/useDismiss';
import type { DrawTool } from '~/lib/areas/draft';
import { $canUndo, $draft, cancelDraft, startDraft, stopReshaping, undo } from '~/stores/drawn';
import { $gisSheet } from '~/stores/gis';
import { addView } from '~/stores/gis-actions';
import GisExportMenu from './GisExportMenu.vue';

defineProps<{
  /** A phone's column of icons. */
  isColumn?: boolean;
}>();
const emit = defineEmits<{ openFile: [] }>();

const AREA_TOOLS: readonly { tool: DrawTool; icon: IconName; label: string; key: string }[] = [
  { tool: 'polygon', icon: 'polygon', label: 'Shape', key: 'A' },
  { tool: 'rectangle', icon: 'rectangle', label: 'Rectangle', key: 'R' },
  { tool: 'circle', icon: 'circle', label: 'Circle', key: 'C' },
];

const draft = useStore($draft);
const canUndo = useStore($canUndo);
const sheet = useStore($gisSheet);
const openMenu = ref<'draw' | 'export' | null>(null);
const root = ref<HTMLElement>();
useDismiss(root, () => (openMenu.value = null));

const isMeasuring = computed(() => draft.value?.tool === 'line');
const isDrawing = computed(() => Boolean(draft.value) && !isMeasuring.value);

const flip = (menu: 'draw' | 'export') => (openMenu.value = openMenu.value === menu ? null : menu);

/** Runs a tool and puts the menus away. */
function use(action: () => void) {
  openMenu.value = null;
  action();
}

function select() {
  cancelDraft();
  stopReshaping();
}
</script>

<template>
  <div
    v-if="isColumn"
    class="tool-column pointer-events-auto absolute top-3 right-(--edge-right) flex flex-col rounded-md border border-border bg-surface shadow-panel"
    role="toolbar"
    aria-label="Map tools"
    aria-orientation="vertical"
  >
    <button
      type="button"
      class="column-tool"
      aria-label="Layers"
      :aria-pressed="sheet === 'layers'"
      @click="$gisSheet.set(sheet === 'layers' ? 'details' : 'layers')"
    >
      <UiIcon name="layers" size="1.25rem" />
    </button>
    <button
      type="button"
      class="column-tool"
      aria-label="Draw a shape"
      :aria-pressed="isDrawing"
      @click="startDraft('polygon')"
    >
      <UiIcon name="polygon" size="1.25rem" />
    </button>
    <button
      type="button"
      class="column-tool"
      aria-label="Measure a line"
      :aria-pressed="isMeasuring"
      @click="startDraft('line')"
    >
      <UiIcon name="ruler" size="1.25rem" />
    </button>
  </div>

  <div v-else ref="root" class="tool-bar pointer-events-auto" role="toolbar" aria-label="Map tools">
    <button
      type="button"
      class="tool"
      :aria-pressed="!draft && !openMenu"
      title="Pick hexagons, or drag to move the map (V)"
      @click="use(select)"
    >
      <UiIcon name="pointer" size="1.125rem" /><span class="tool-name">Select</span>
    </button>
    <div class="relative">
      <button
        type="button"
        class="tool"
        :class="{ 'is-on': isDrawing || openMenu === 'draw' }"
        title="Draw an area"
        aria-haspopup="true"
        :aria-expanded="openMenu === 'draw'"
        @click="flip('draw')"
      >
        <UiIcon name="polygon" size="1.125rem" /><span class="tool-name">Draw</span>
        <UiIcon name="chevron-down" size="0.875rem" />
      </button>
      <div v-if="openMenu === 'draw'" class="tool-menu w-65 p-1.5" role="group" aria-label="Draw an area">
        <button
          v-for="{ tool, icon, label, key } in AREA_TOOLS"
          :key="tool"
          type="button"
          class="menu-item"
          @click="use(() => startDraft(tool))"
        >
          <UiIcon :name="icon" size="1.125rem" /><span class="flex-1">{{ label }}</span
          ><kbd>{{ key }}</kbd>
        </button>
        <hr class="my-1.5 border-border" />
        <button type="button" class="menu-item" @click="use(addView)">
          <UiIcon name="viewport" size="1.125rem" />The map’s view
        </button>
        <button type="button" class="menu-item" @click="use(() => emit('openFile'))">
          <UiIcon name="file" size="1.125rem" />Open a GeoJSON file
        </button>
      </div>
    </div>
    <button
      type="button"
      class="tool"
      :aria-pressed="isMeasuring"
      title="Measure a line (M)"
      @click="use(() => startDraft('line'))"
    >
      <UiIcon name="ruler" size="1.125rem" /><span class="tool-name">Measure</span>
    </button>
    <span class="divider" aria-hidden="true"></span>
    <button type="button" class="tool" title="Undo" :aria-disabled="!canUndo" @click="use(undo)">
      <UiIcon name="undo" size="1.125rem" /><span class="tool-name">Undo</span>
    </button>
    <div class="relative">
      <button
        type="button"
        class="tool"
        :class="{ 'is-on': openMenu === 'export' }"
        title="Save or share"
        aria-haspopup="true"
        :aria-expanded="openMenu === 'export'"
        @click="flip('export')"
      >
        <UiIcon name="share" size="1.125rem" /><span class="tool-name">Export</span>
      </button>
      <GisExportMenu v-if="openMenu === 'export'" class="tool-menu w-75" @close="openMenu = null" />
    </div>
  </div>
</template>

<style scoped>
.tool-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  width: max-content;
  height: 100%;
  padding: 0 0.1875rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.tool {
  display: inline-flex;
  align-items: center;
  gap: 0.4375rem;
  height: 2.25rem;
  padding: 0 0.625rem;
  border-radius: var(--radius);
  color: var(--text-muted);
  font-size: 0.8125rem;
  white-space: nowrap;
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}
.tool:not([aria-disabled='true']):hover {
  background: var(--surface-2);
  color: var(--text);
}
.tool[aria-pressed='true'],
.tool.is-on {
  background: var(--accent-soft);
  box-shadow: inset 0 0 0 1px var(--accent);
  color: var(--text);
}
.tool[aria-disabled='true'] {
  opacity: 0.45;
  cursor: default;
}
.divider {
  width: 1px;
  height: 1.375rem;
  margin: 0 0.25rem;
  background: var(--border);
}
.tool-menu {
  position: absolute;
  top: calc(100% + 0.625rem);
  left: 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius);
  font-size: 0.875rem;
  text-align: left;
}
.menu-item:hover {
  background: var(--surface-2);
}
.menu-item svg,
kbd {
  color: var(--text-subtle);
}
kbd {
  font-family: inherit;
  font-size: 0.75rem;
}
.tool:focus-visible,
.menu-item:focus-visible,
.column-tool:focus-visible {
  outline-offset: -2px;
}
.column-tool {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  color: var(--text-muted);
}
.column-tool[aria-pressed='true'] {
  background: var(--accent-soft);
  color: var(--text);
}
/* No room for the words beside the search and the page's own controls. */
@media (max-width: 1139.98px) {
  .tool-name {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
