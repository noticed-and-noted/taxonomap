<script setup lang="ts">
/** What the panel is on: a drawn one's name, which can be typed over, or what the figures count, over a line saying what that is. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { isArea, MAX_NAME_LENGTH } from '~/lib/areas/model';
import { sizeText } from '~/lib/areas/words';
import { placeName } from '~/lib/gis/naming';
import { sizeOfHexes } from '~/lib/gis/sizes';
import { hexagonsText } from '~/lib/gis/words';
import { centreOf } from '~/lib/richness/hexGrid';
import { $selectedIndex, renameItem } from '~/stores/drawn';
import { $towns } from '~/stores/gis';
import { $selection } from '~/stores/gis-selection';

const props = defineProps<{
  /** How many hexagons are in view; undefined while they are counted. */
  viewCount: number | undefined;
}>();

const selection = useStore($selection);
const selectedIndex = useStore($selectedIndex);
const towns = useStore($towns);

const drawnName = computed(() => ('item' in selection.value ? selection.value.item.name : null));
const heading = computed(() => {
  if (selection.value.kind === 'place')
    return placeName([selection.value.point[0], selection.value.point[1]], towns.value);
  if (selection.value.kind !== 'hexes') return 'Everything in view';
  const { hexes } = selection.value;
  return hexes.length > 1 ? hexagonsText(hexes.length) : placeName(centreOf(hexes[0]!), towns.value);
});
const detail = computed(() => {
  if ('item' in selection.value) return isArea(selection.value.item) ? 'Drawn area' : 'Measured line';
  if (selection.value.kind === 'place') return 'One exact place';
  if (selection.value.kind === 'view') return props.viewCount === undefined ? '' : hexagonsText(props.viewCount);
  const { hexes } = selection.value;
  const size = sizeText(sizeOfHexes(hexes));
  return hexes.length > 1 ? size : `One hexagon, ${size}`;
});

/** Keeps the typed name, or puts the old one back when nothing is left of it. */
function rename(event: Event) {
  const input = event.target as HTMLInputElement;
  renameItem(selectedIndex.value!, input.value);
  input.value = drawnName.value!;
}
</script>

<template>
  <span class="block w-full min-w-0">
    <input
      v-if="drawnName !== null"
      type="text"
      class="name-input"
      aria-label="Name"
      autocomplete="off"
      :maxlength="MAX_NAME_LENGTH"
      :value="drawnName"
      @change="rename"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
    />
    <span v-else class="block truncate font-serif text-lg leading-6">{{ heading }}</span>
    <span class="block h-4 truncate font-sans text-xs leading-4 text-subtle tabular-nums">{{ detail }}</span>
  </span>
</template>

<style scoped>
.name-input {
  width: 100%;
  min-width: 0;
  height: 2rem;
  margin-left: -0.4375rem;
  padding: 0 0.375rem;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: none;
  font-family: var(--font-serif);
  font-size: 1.125rem;
  text-overflow: ellipsis;
}
.name-input:hover,
.name-input:focus {
  border-color: var(--border-strong);
}
</style>
