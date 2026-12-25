<script setup lang="ts">
/** GIS mode's right panel, or its sheet on phones: what the selection is, and its figures or the table. */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import BottomSheet from '~/components/molecules/BottomSheet.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { useGisFigures } from '~/composables/useGisFigures';
import { groupTitleIn } from '~/lib/gis/layerNames';
import type { GroupCatalogue } from '~/lib/richness/catalogue';
import { $draft, $isReshaping, clearSelection, toggleReshaping } from '~/stores/drawn';
import { $isTableOpen, $ratedGroup } from '~/stores/gis';
import { zoomToSelection } from '~/stores/gis-actions';
import { $selection } from '~/stores/gis-selection';
import GisDetailsBody from './GisDetailsBody.vue';
import GisTitle from './GisTitle.vue';

const props = defineProps<{ catalogue: GroupCatalogue | undefined; isSheet: boolean; isOpen: boolean }>();

const figures = useGisFigures();
const selection = useStore($selection);
const isTableOpen = useStore($isTableOpen);
const isReshaping = useStore($isReshaping);
const ratedGroup = useStore($ratedGroup);
const draft = useStore($draft);

const groupTitle = computed(() => groupTitleIn(props.catalogue, ratedGroup.value));
const viewCount = computed(() => figures.coverage.value.value?.hexes.length);
const isDrawn = computed(() => 'item' in selection.value);
const canClear = computed(() => selection.value.kind !== 'view');

/** Drops the phone's sheet to half its height when a drawing starts, to show the map. */
const glances = ref(0);
watch([draft, isReshaping], ([now, reshaping]) => {
  if (now || reshaping) glances.value++;
});
</script>

<template>
  <BottomSheet v-if="isSheet" title="Details" flush :open="isOpen" :map-glance="glances">
    <template #title><GisTitle :view-count="viewCount" /></template>
    <template v-if="canClear" #actions>
      <QuietIconButton icon="close" label="Clear the selection" @click="clearSelection" />
    </template>
    <GisDetailsBody :figures="figures" :group-title="groupTitle" />
  </BottomSheet>
  <section
    v-else
    class="gis-details side-panel pointer-events-auto absolute top-3 right-(--edge-right) bottom-3 z-20 flex w-(--panel-width) flex-col overflow-hidden rounded-lg border border-border bg-surface text-sm shadow-panel"
    :class="{ 'is-table': isTableOpen }"
    aria-labelledby="gis-details-title"
  >
    <h2 id="gis-details-title" class="sr-only">Details</h2>
    <header class="flex min-h-15.5 shrink-0 items-center gap-1.5 border-b border-border pr-2 pl-4">
      <GisTitle class="flex-1" :view-count="viewCount" />
      <button
        type="button"
        class="panel-action"
        title="Show the figures as a table (T)"
        :aria-pressed="isTableOpen"
        @click="$isTableOpen.set(!isTableOpen)"
      >
        <UiIcon name="table" size="1rem" />{{ isTableOpen ? 'Close table' : 'Table' }}
      </button>
      <QuietIconButton v-if="canClear" icon="close" label="Clear the selection" @click="clearSelection" />
    </header>
    <div v-if="isDrawn && !isTableOpen" class="flex gap-2 border-b border-border px-4 py-2.5">
      <button type="button" class="panel-action" @click="zoomToSelection">
        <UiIcon name="viewport" size="1rem" />Zoom to
      </button>
      <button type="button" class="panel-action" :aria-pressed="isReshaping" @click="toggleReshaping">
        <UiIcon name="pencil" size="1rem" />Reshape
      </button>
    </div>
    <GisDetailsBody :figures="figures" :group-title="groupTitle" />
  </section>
</template>

<style scoped>
.panel-action {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  font-size: 0.8125rem;
  white-space: nowrap;
}
.panel-action:hover {
  border-color: var(--border-strong);
}
.panel-action[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.panel-action svg {
  color: var(--text-muted);
}
</style>
