<script setup lang="ts">
/** Mystery Hex's globe: a click, a tap or Enter puts the pin down. */
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre derives its worker URL from import.meta.url, which breaks once bundled (see MapCanvas.vue).
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import WebglNotice from '~/components/organisms/map/WebglNotice.vue';
import type { Place } from '~/lib/mystery-hex/geo';
import { createGuessMap, type GuessMap } from '~/lib/mystery-hex/guessMap';
import type { Puzzle } from '~/lib/mystery-hex/puzzles';

const props = defineProps<{
  pin: Place | null;
  guesses: readonly Place[];
  /** The puzzle, once its round is over. */
  answer: Puzzle | null;
}>();
const emit = defineEmits<{ pick: [place: Place] }>();

const container = ref<HTMLDivElement>();
const guessMap = shallowRef<GuessMap>();
const isUnsupported = ref(false);

onMounted(async () => {
  if (!document.createElement('canvas').getContext('webgl2')) {
    isUnsupported.value = true;
    return;
  }
  const maplibre = await import('maplibre-gl');
  maplibre.setWorkerUrl(mapWorkerUrl);
  if (container.value) guessMap.value = await createGuessMap(maplibre, container.value, (place) => emit('pick', place));
});
onBeforeUnmount(() => guessMap.value?.destroy());

watch([guessMap, () => props.pin], ([globe, pin]) => globe?.showPin(pin));
watch([guessMap, () => props.guesses], ([globe, guesses]) => globe?.showGuesses(guesses));
watch([guessMap, () => props.answer], ([globe, answer]) => answer && globe?.showAnswer(answer));
</script>

<template>
  <div class="guess-globe relative size-full" data-testid="guess-globe">
    <div ref="container" class="size-full" role="region" aria-label="Globe"></div>
    <div class="crosshair" aria-hidden="true"></div>
    <div class="zoom-buttons">
      <button type="button" aria-label="Zoom in" @click="guessMap?.zoomBy(1)">+</button>
      <button type="button" aria-label="Zoom out" @click="guessMap?.zoomBy(-1)">−</button>
    </div>
    <WebglNotice v-if="isUnsupported" />
  </div>
</template>

<style scoped>
.zoom-buttons {
  position: absolute;
  right: 0.75rem;
  bottom: 3.25rem;
  display: grid;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.zoom-buttons button {
  width: 2.5rem;
  height: 2.5rem;
  font-size: 1.25rem;
}

.zoom-buttons button:hover {
  background: var(--surface-2);
}

/* Pinching zooms, and the globe needs the room. */
@media (max-width: 767.98px) {
  .zoom-buttons {
    display: none;
  }
}

/* Where Enter puts the pin: shown only while the globe has keyboard focus. */
.crosshair {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 22px;
  height: 22px;
  margin: -11px 0 0 -11px;
  border: 2px solid var(--accent);
  border-radius: 50%;
  opacity: 0;
  pointer-events: none;
}

.guess-globe:has(canvas:focus-visible) .crosshair {
  opacity: 1;
}
</style>

<style>
/* MapLibre's own DOM, so unscoped. */
.guess-globe .maplibregl-canvas {
  cursor: crosshair;
}

.guess-globe .maplibregl-ctrl.maplibregl-ctrl-attrib {
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  color: var(--text-muted);
}

.guess-globe .maplibregl-ctrl.maplibregl-ctrl-attrib a {
  color: var(--text);
  text-decoration: underline;
}

[data-theme='dark'] .guess-globe .maplibregl-ctrl-attrib-button {
  filter: invert(1);
}

.guess-marker {
  display: grid;
  width: 1.625rem;
  height: 1.625rem;
  place-items: center;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--text);
  color: var(--surface);
  font-size: 0.75rem;
  font-weight: 600;
  pointer-events: none;
}

.guess-marker.pending {
  width: 1.25rem;
  height: 1.25rem;
  background: var(--accent);
}
</style>
