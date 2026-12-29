<script setup lang="ts">
/**
 * The way back from the map on its own: a button that fades once the viewer is still, or dragging the map, and
 * returns when the pointer moves or the map is tapped. Escape does the same as the button.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import { $isMapOnly } from '~/stores/map-view-mode';

const SHOWN_MS = 3000;

const isShown = ref(true);
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

function show() {
  isShown.value = true;
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => (isShown.value = false), SHOWN_MS);
}

function onPointerMove(event: PointerEvent) {
  const isDragging = event.buttons !== 0;
  if (!isDragging) show();
}

const showControls = () => $isMapOnly.set(false);

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return show();
  // Only this, not also what Escape does on the map or in a panel out of sight.
  event.stopPropagation();
  showControls();
}

onMounted(() => {
  show();
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('click', show);
  window.addEventListener('keydown', onKeyDown, { capture: true });
});
onBeforeUnmount(() => {
  clearTimeout(fadeTimer);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('click', show);
  window.removeEventListener('keydown', onKeyDown, { capture: true });
});
</script>

<template>
  <button
    type="button"
    class="show-controls absolute z-20 flex h-11 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm shadow-panel hover:bg-surface-2"
    :class="{ faded: !isShown }"
    @click="showControls"
  >
    Show controls
    <KeyHint keys="Esc" class="esc-hint" aria-hidden="true" />
  </button>
</template>

<style scoped>
.show-controls {
  top: max(0.75rem, env(safe-area-inset-top));
  right: var(--edge-right);
  transition: opacity var(--dur-slow) var(--ease);
}

.show-controls.faded:not(:focus-visible) {
  opacity: 0;
}

/* No Escape key to press. */
@media (pointer: coarse) {
  .esc-hint {
    display: none;
  }
}
</style>
