<script setup lang="ts">
/**
 * The areas as a row of chips to pick from, with a button to add another, then what can be done to the picked one:
 * show it on the map, rename it or take it away (the browser's Back brings it back).
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, ref, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { MAX_AREAS, MAX_NAME_LENGTH, ringOf } from '~/lib/areas/model';
import { boundsOf } from '~/lib/map/recordFit';
import { $areas, $selectedAreaIndex, removeArea, renameArea, selectArea } from '~/stores/areas';
import { $flyTo } from '~/stores/map-messages';

const emit = defineEmits<{ add: [] }>();

const areas = useStore($areas);
const selectedIndex = useStore($selectedAreaIndex);
const selected = computed(() => areas.value[selectedIndex.value]!);
const isFull = computed(() => areas.value.length >= MAX_AREAS);

/** The name being typed; null while it isn't being renamed. */
const typedName = ref<string | null>(null);
const nameInput = ref<HTMLInputElement>();
watch(selectedIndex, () => (typedName.value = null));

async function startRename() {
  typedName.value = selected.value.name;
  await nextTick();
  nameInput.value?.select();
}

function saveName() {
  if (typedName.value !== null) renameArea(selectedIndex.value, typedName.value);
  typedName.value = null;
}

function showOnMap() {
  $flyTo.set({ kind: 'bounds', bbox: boundsOf(ringOf(selected.value.shape)) });
}
</script>

<template>
  <div class="shrink-0 border-b border-border px-3 pt-2.5 pb-1.5">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Areas">
      <button
        v-for="(area, index) in areas"
        :key="index"
        type="button"
        class="chip"
        :class="{ 'is-picked': index === selectedIndex }"
        :aria-pressed="index === selectedIndex"
        @click="selectArea(index)"
      >
        <span class="truncate">{{ area.name }}</span>
      </button>
      <button v-if="!isFull" type="button" class="chip" @click="emit('add')">
        <UiIcon name="plus" size="0.875rem" />Add area
      </button>
    </div>
    <div class="mt-1 flex items-center">
      <form v-if="typedName !== null" class="flex flex-1 gap-1.5" @submit.prevent="saveName">
        <input
          ref="nameInput"
          v-model="typedName"
          class="name-input"
          aria-label="Area name"
          autocomplete="off"
          :maxlength="MAX_NAME_LENGTH"
          @keydown.esc.stop="typedName = null"
        />
        <button type="submit" class="row-action text-[0.8125rem]">Save</button>
      </form>
      <template v-else>
        <h3 class="min-w-0 flex-1 truncate pl-1 font-sans text-sm font-medium">{{ selected.name }}</h3>
        <QuietIconButton icon="viewport" :label="`Show ${selected.name} on the map`" @click="showOnMap" />
        <QuietIconButton icon="pencil" :label="`Rename ${selected.name}`" @click="startRename" />
        <QuietIconButton icon="trash" :label="`Remove ${selected.name}`" @click="removeArea(selectedIndex)" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  max-width: 100%;
  min-height: 2rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text-muted);
  font-size: 0.8125rem;
  transition: background-color var(--dur-fast) var(--ease);
}

@media (hover: hover) {
  .chip:hover {
    background: var(--surface-2);
    color: var(--text);
  }
}

.chip.is-picked {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}

.name-input {
  flex: 1;
  min-width: 0;
  height: 2rem;
  padding: 0 0.5rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.875rem;
}

@media (max-width: 767px), (pointer: coarse) {
  .chip,
  .name-input {
    min-height: 2.75rem;
  }

  /* iOS Safari zooms the page in on a smaller field. */
  .name-input {
    font-size: 1rem;
  }
}
</style>
