<script setup lang="ts">
/** The areas and lines drawn, each a row to select it by; or, with none, the ways to add one. */
import { useStore } from '@nanostores/vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { isArea, MAX_AREAS } from '~/lib/areas/model';
import { shapeText } from '~/lib/areas/words';
import { $areas, $drawn, $selectedIndex, removeItem, selectItem, startDraft } from '~/stores/drawn';
import { addView } from '~/stores/gis-actions';

const emit = defineEmits<{ openFile: [] }>();

const items = useStore($drawn);
const areas = useStore($areas);
const selectedIndex = useStore($selectedIndex);
</script>

<template>
  <section aria-label="Areas and lines">
    <header class="flex h-11 items-center justify-between border-b border-border px-4">
      <h3 class="font-serif text-base">Areas and lines</h3>
      <span class="text-xs text-subtle tabular-nums">{{ areas.length }} of {{ MAX_AREAS }}</span>
    </header>
    <template v-if="!items.length">
      <p class="px-4 pt-3.5 pb-4 text-xs leading-relaxed text-subtle">
        Nothing drawn yet. An area gives you its own coverage, years and species.
      </p>
      <div class="px-1 pb-2">
        <button type="button" class="way" @click="startDraft('polygon')">
          <UiIcon name="polygon" size="1.125rem" />Draw a shape
        </button>
        <button type="button" class="way" @click="addView">
          <UiIcon name="viewport" size="1.125rem" />Use the map’s view
        </button>
        <button type="button" class="way" @click="emit('openFile')">
          <UiIcon name="file" size="1.125rem" />Open a GeoJSON file
        </button>
      </div>
    </template>
    <ul v-else>
      <li v-for="(item, index) in items" :key="index" class="item" :class="{ selected: index === selectedIndex }">
        <button
          type="button"
          class="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
          :aria-pressed="index === selectedIndex"
          @click="selectItem(index === selectedIndex ? null : index)"
        >
          <UiIcon :name="isArea(item) ? 'polygon' : 'ruler'" size="1rem" />
          <span class="min-w-0 flex-1 truncate">{{ item.name }}</span>
          <span class="text-[0.8125rem] text-muted tabular-nums">{{ shapeText(item.shape) }}</span>
        </button>
        <button type="button" class="bin" :aria-label="`Delete ${item.name}`" @click="removeItem(index)">
          <UiIcon name="trash" size="0.9375rem" />
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.way {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius);
  text-align: left;
}
.way svg {
  color: var(--text-subtle);
}
.way:hover,
.item:hover {
  background: var(--surface-2);
}
.item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.5rem 0 1rem;
}
.item.selected {
  background: var(--accent-soft);
  box-shadow: inset 2px 0 var(--accent);
}
.bin {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: var(--radius);
  color: var(--text-subtle);
}
.bin:hover {
  background: var(--surface-3);
  color: var(--text);
}
@media (max-width: 767px), (pointer: coarse) {
  .bin {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
