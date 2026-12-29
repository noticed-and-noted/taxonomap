<script setup lang="ts">
/** The layers panel's Add button, with a menu of the groups that aren't layers yet. A new layer goes on top, alone. */
import { useStore } from '@nanostores/vue';
import { computed, ref, useTemplateRef } from 'vue';
import { useDismiss } from '~/composables/useDismiss';
import { offeredLayers, type OfferedLayer } from '~/lib/gis/layerNames';
import { subjectName } from '~/lib/gis/layers';
import type { GroupCatalogue } from '~/lib/richness/catalogue';
import { $layers, showLayer } from '~/stores/gis';

const props = defineProps<{ catalogue: GroupCatalogue | undefined }>();

const layers = useStore($layers);
const isOpen = ref(false);
const root = useTemplateRef<HTMLElement>('root');
const trigger = useTemplateRef<HTMLElement>('trigger');
useDismiss(root, () => (isOpen.value = false), trigger);

const offered = computed(() => (props.catalogue ? offeredLayers(props.catalogue, layers.value) : []));
const groups = computed(() => offered.value.filter(({ subject }) => subject.kind === 'recorded'));
const others = computed(() => offered.value.filter(({ subject }) => subject.kind === 'records'));

function add({ subject }: OfferedLayer) {
  showLayer(subject);
  isOpen.value = false;
}
</script>

<template>
  <div ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      class="row-action text-[0.8125rem]"
      aria-haspopup="true"
      :aria-expanded="isOpen"
      :aria-disabled="!catalogue"
      @click="isOpen = Boolean(catalogue) && !isOpen"
    >
      Add
    </button>
    <div
      v-if="isOpen"
      class="add-menu absolute top-full right-0 z-10 mt-1.5 max-h-80 w-52.5 overflow-y-auto rounded-lg border border-border-strong bg-surface p-1.5 shadow-panel"
      role="group"
      aria-label="Add a layer"
    >
      <p class="px-2.5 py-1 text-xs text-subtle">How well recorded</p>
      <button
        v-for="layer in groups"
        :key="subjectName(layer.subject)"
        type="button"
        class="option"
        @click="add(layer)"
      >
        {{ layer.title }}
      </button>
      <button
        v-for="layer in others"
        :key="subjectName(layer.subject)"
        type="button"
        class="option mt-1.5 border-t border-border"
        @click="add(layer)"
      >
        {{ layer.title }}
      </button>
      <p class="px-2.5 py-1 text-xs text-subtle">Search above for any other group.</p>
    </div>
  </div>
</template>

<style scoped>
.option {
  display: block;
  width: 100%;
  min-height: 2rem;
  padding: 0 0.625rem;
  border-radius: var(--radius);
  color: var(--text-muted);
  font-size: 0.8125rem;
  text-align: left;
}
.option:hover {
  background: var(--surface-2);
  color: var(--text);
}
.option:focus-visible {
  outline-offset: -2px;
}
@media (max-width: 767px), (pointer: coarse) {
  .option {
    min-height: 2.75rem;
  }
}
</style>
