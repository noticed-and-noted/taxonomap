<script setup lang="ts">
/**
 * A dot picked zoomed out, where several places share one: a small card beside it (over the phone's bottom bar) that
 * says what it stands for, and leads closer in or to its species. Escape or its close button puts it away.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import { useDotSource } from '~/composables/useDotSource';
import { coordinates, distance, full, pluralise } from '~/lib/format';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { exploreDot } from '~/stores/dot-explore';
import { $pickedDotAt, $pickedDotTown } from '~/stores/dots';
import { clearHexSelection, $selectedHex } from '~/stores/explorer';
import { $flyTo, $hexGeometry } from '~/stores/map-messages';

defineProps<{ isSheet: boolean }>();

/** Between the dot and the card, and the card and the map's edges, in px. */
const GAP_PX = 28;
const EDGE_PX = 12;
/** Clear of the header. */
const TOP_PX = 68;
/** Zooming in this far past the dot's tile spreads its square over the middle of the map. */
const ZOOMS_CLOSER = 7.6;
const CLOSEST_ZOOM = 14;
const METRES_PER_KM = 1_000;
const TWO_DIGITS = 2;

const at = useStore($pickedDotAt);
const town = useStore($pickedDotTown);
const picked = useStore($selectedHex);
const geometry = useStore($hexGeometry);
const { source, isLoading } = useDotSource();

const title = computed(() => {
  if (town.value) return `Near ${town.value}`;
  return picked.value ? coordinates(picked.value[0], picked.value[1]) : '';
});
/** How wide the dot's square is on the ground, in words. */
const across = computed(() => {
  if (!geometry.value) return '';
  const metres = Math.sqrt(ringAreaKm2(geometry.value.ring)) * METRES_PER_KM;
  return distance(Number(metres.toPrecision(TWO_DIGITS)));
});
/** A dot from a link comes without its count. */
const count = computed(() => geometry.value?.tileTotal ?? 0);

const card = ref<HTMLElement>();
const size = ref({ width: 0, height: 0, mapWidth: 0, mapHeight: 0 });
let observer: ResizeObserver | undefined;
function measure() {
  const map = card.value?.offsetParent;
  if (!card.value || !map) return;
  size.value = {
    width: card.value.offsetWidth,
    height: card.value.offsetHeight,
    mapWidth: map.clientWidth,
    mapHeight: map.clientHeight,
  };
}
onMounted(() => {
  observer = new ResizeObserver(measure);
  observer.observe(card.value!);
  observer.observe(card.value!.offsetParent!);
});
onBeforeUnmount(() => observer?.disconnect());

/** Beside the dot, on the side with room, and wholly on the map. */
const place = computed(() => {
  if (!at.value) return { visibility: 'hidden' as const };
  const { width, height, mapWidth, mapHeight } = size.value;
  const isRight = at.value.x + GAP_PX + width + EDGE_PX <= mapWidth;
  const left = isRight ? at.value.x + GAP_PX : at.value.x - GAP_PX - width;
  const top = Math.min(Math.max(at.value.y - height / 2, TOP_PX), mapHeight - height - EDGE_PX);
  return { left: `${Math.max(EDGE_PX, left)}px`, top: `${top}px` };
});

function zoomIn() {
  if (!picked.value) return;
  const [lng, lat, tileZoom = 0] = picked.value;
  clearHexSelection();
  $flyTo.set({ kind: 'point', lng, lat, zoom: Math.min(CLOSEST_ZOOM, tileZoom + ZOOMS_CLOSER) });
}
</script>

<template>
  <section
    ref="card"
    class="dot-card"
    :class="{ 'is-sheet': isSheet }"
    :style="isSheet ? undefined : place"
    aria-label="This dot"
    data-testid="dot-card"
    @keydown.esc="clearHexSelection"
  >
    <WindowHeader class="border-b-0!" :title="title" close-label="Close" @close="clearHexSelection" />
    <div class="grid gap-3 px-4 pb-3.5 text-sm">
      <div>
        <p v-if="count" class="font-medium tabular-nums">{{ full(count) }} {{ pluralise(count, 'record') }}</p>
        <p class="text-muted">Every place in a square about {{ across }} across shares this dot</p>
      </div>
      <div v-if="source || isLoading" class="border-t border-border pt-2.5" aria-live="polite">
        <p class="text-muted">Mostly from</p>
        <a v-if="source" :href="`https://www.gbif.org/dataset/${source.key}`" target="_blank" rel="noopener">{{
          source.title
        }}</a>
        <SkeletonBlock v-else height="0.875rem" width="70%" label="Finding the source" />
      </div>
      <div class="flex gap-2">
        <button type="button" class="row-action row-action-primary" @click="zoomIn">
          <UiIcon name="search" />Zoom in
        </button>
        <button type="button" class="row-action" @click="exploreDot">Species here</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dot-card {
  position: absolute;
  z-index: 20;
  width: 19.75rem;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.dot-card.is-sheet {
  inset: auto var(--header-gap) calc(var(--phone-bar-top) + 0.5rem);
  width: auto;
}
</style>
