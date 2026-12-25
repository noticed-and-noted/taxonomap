<script setup lang="ts">
/** Saves or shares what GIS mode shows: a link, the areas' figures for a spreadsheet, or their outlines for a GIS program. */
import { useStore } from '@nanostores/vue';
import { computed, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import { classifyError } from '~/lib/gbif';
import { saveFigures } from '~/lib/gis/export';
import { joinNames } from '~/lib/gis/words';
import { $drawn } from '~/stores/drawn';
import { $ratedGroup } from '~/stores/gis';
import { saveOutlines } from '~/stores/gis-actions';
import { $selection, $selectionFilter, $countedHexes } from '~/stores/gis-selection';

const emit = defineEmits<{ close: [] }>();

const items = useStore($drawn);
const status = ref('');
const isSaving = ref(false);
const contents = computed(() =>
  hasItems.value ? joinNames(items.value.map(({ name }) => name)) : 'Everything in view',
);
const hasItems = computed(() => items.value.length > 0);

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    status.value = 'Link copied.';
  } catch {
    // Copying is refused without a secure page or permission.
    status.value = 'The link could not be copied. Copy it from the address bar.';
  }
}

async function saveCsv() {
  if (isSaving.value) return;
  isSaving.value = true;
  status.value = 'Counting records…';
  try {
    await saveFigures({
      items: $drawn.get(),
      group: $ratedGroup.get(),
      view: $selection.get().kind === 'view' ? { filter: $selectionFilter.get(), counted: $countedHexes.get() } : null,
    });
    status.value = 'Figures saved.';
  } catch (failure) {
    const isBusy = classifyError(failure) === 'unavailable';
    status.value = isBusy ? 'GBIF is busy right now. Try again soon.' : 'The figures could not be saved. Try again.';
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <section aria-label="Export">
    <WindowHeader title="Export" close-label="Close" @close="emit('close')" />
    <div class="p-1.5">
      <p class="truncate px-3 pt-1.5 pb-1 text-xs text-subtle">{{ contents }}</p>
      <button type="button" class="export-item" @click="copyLink">
        <UiIcon name="link" size="1.125rem" />
        <span>Copy a link<small>Opens these layers and areas again</small></span>
      </button>
      <button type="button" class="export-item" :aria-busy="isSaving" @click="saveCsv">
        <UiIcon name="table" size="1.125rem" />
        <span>Figures as CSV<small>Records, species and coverage</small></span>
      </button>
      <button type="button" class="export-item" :disabled="!hasItems" @click="saveOutlines">
        <UiIcon name="polygon" size="1.125rem" />
        <span
          >Outline as GeoJSON<small>{{
            hasItems ? 'Opens in QGIS and other maps' : 'Draw an area or a line first'
          }}</small></span
        >
      </button>
      <p v-if="status" class="px-3 py-1.5 text-xs text-muted" role="status">{{ status }}</p>
    </div>
  </section>
</template>

<style scoped>
.export-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius);
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-align: left;
}
.export-item:hover:not(:disabled) {
  background: var(--surface-2);
}
.export-item:disabled {
  color: var(--text-subtle);
  cursor: default;
}
.export-item svg {
  color: var(--text-subtle);
}
small {
  display: block;
  color: var(--text-subtle);
  font-size: 0.75rem;
  line-height: 1rem;
}
</style>
