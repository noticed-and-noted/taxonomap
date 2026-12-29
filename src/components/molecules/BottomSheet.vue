<script setup lang="ts">
/**
 * Mobile bottom sheet with three snap points (peek / half / full). Drag it from anywhere, buttons included
 * (pointer events; a list that can still scroll takes the drag first), or use the handle button / arrow keys to snap.
 * It keeps its place while typing: the browser scrolls the page to keep the focused field above the keyboard.
 * It has no close button: sliding it down, Escape on the handle or the bottom bar's button that opened it closes it.
 */
import { computed, ref, watch } from 'vue';

import type { SubtitlePart } from '~/components/atoms/PanelSubtitle.vue';
import { useSheetSnap } from '~/composables/useSheetSnap';

import WindowHeader from './WindowHeader.vue';

const props = defineProps<{
  title: string;
  open: boolean;
  /** Small details after the title, the first muted and the rest fainter. */
  subtitle?: readonly SubtitlePart[] | undefined;
  /** The body neither pads nor scrolls: its content fills it and scrolls its own parts. */
  flush?: boolean;
  /** Each change drops a taller sheet back to half height, for something it did to the map behind it. */
  mapGlance?: number | undefined;
}>();
/** `closed` fires once the sheet has slid away. */
const emit = defineEmits<{ close: []; closed: [] }>();

// Peek leaves room for a results panel's header, one-line stats, tabs, search and its first row.
const PARTIAL_SNAPS = [0.3, 0.55] as const;
const HALF = 1;
const FULL = PARTIAL_SNAPS.length;

const sheet = ref<HTMLElement>();

/** A snap's height in px; full is the sheet's max-height, which CSS works out. */
function heightAt(index: number) {
  const share = PARTIAL_SNAPS[index];
  if (share !== undefined) return share * window.innerHeight;
  return sheet.value ? parseFloat(getComputedStyle(sheet.value).maxHeight) : window.innerHeight;
}

const { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown } = useSheetSnap({
  snapCount: FULL + 1,
  initial: HALF,
  heightAt,
  onDismiss: () => emit('close'),
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) snap.value = HALF;
  },
);

watch(
  () => props.mapGlance,
  () => (snap.value = Math.min(snap.value, HALF)),
);

const height = computed(() => {
  const share = PARTIAL_SNAPS[snap.value];
  // Whole pixels: iOS rounds stuck tabs and the rows under them differently, leaving a line of rows showing above the tabs.
  const snapHeight = share === undefined ? 'var(--full-height)' : `round(${share * 100}dvh, 1px)`;
  return `calc(${snapHeight} - ${dragOffset.value}px)`;
});
const snapLabel = computed(() => ['collapsed', 'half height', 'full height'][snap.value]);

/** Escape closes the sheet; the arrows move it between snaps. */
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
  else onKeydown(event);
}
</script>

<template>
  <!-- appear: a sheet created already open (near me, a panel in a shared link) slides up too. -->
  <Transition name="sheet" appear @after-leave="emit('closed')">
    <section
      v-if="open"
      ref="sheet"
      class="bottom-sheet absolute inset-x-0 z-20 flex flex-col rounded-t-lg border-t border-border bg-surface shadow-panel"
      :class="{ dragging: isDragging }"
      :data-sheet-full="snap === FULL || undefined"
      :style="{ height }"
      :aria-label="title"
      v-on="dragEvents"
    >
      <!-- Floats over the header's middle, so the title centres in the bar as if there were no handle. -->
      <button
        type="button"
        class="handle-btn absolute inset-x-0 top-0 z-10 mx-auto flex w-24 touch-none select-none justify-center pb-4 pt-2"
        :aria-label="`Resize panel (currently ${snapLabel})`"
        @click="onHandleClick"
        @keydown="onKey"
      >
        <span class="block h-1 w-10 rounded-full bg-border-strong"></span>
      </button>
      <!-- Under the handle: holds fixed layers (a title-bar menu, as IconMenu's) so they leave the handle showing. -->
      <div class="sheet-content flex min-h-0 flex-1 flex-col">
        <WindowHeader class="sheet-header touch-none select-none" :title="title" :subtitle="subtitle" is-stacked>
          <template v-if="$slots.leading" #leading><slot name="leading" /></template>
          <template v-if="$slots.title" #title><slot name="title" /></template>
          <template v-if="$slots.actions" #actions><slot name="actions" /></template>
        </WindowHeader>
        <!-- Fixed above the scrolling body (e.g. tabs). -->
        <div v-if="$slots.top" class="px-4"><slot name="top" /></div>
        <div v-if="flush" data-sheet-body class="flex min-h-0 flex-1 flex-col pb-[var(--sheet-inset)]">
          <slot />
        </div>
        <div
          v-else
          data-sheet-body
          class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,var(--sheet-inset))] pt-3"
        >
          <slot />
        </div>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.bottom-sheet {
  /* The browser pans only lists that scroll; everywhere else a finger drags the sheet. */
  touch-action: none;
  /* Room for the home indicator; zero where the sheet sits on a bar that already clears it. */
  --sheet-inset: env(safe-area-inset-bottom);
  /* What the sheet stands on, set by the page. */
  --sheet-floor: 0px;
  /* Fully open it covers the header, stopping as far from the top as the search bar does. */
  --full-height: calc(100dvh - var(--header-gap) - var(--sheet-floor));
  bottom: var(--sheet-floor);
  max-height: var(--full-height);
  transition: height var(--dur) var(--ease);
}
.bottom-sheet.dragging {
  transition: none;
}
.sheet-content {
  contain: layout;
}

/* Taller than a window's bar, so the 44px phone close button clears the hairline by 2px. */
.sheet-header {
  height: 3.25rem;
  /* The handle's row (its 0.5rem inset and bar), so a title with its subtitle under it clears the handle. */
  margin-top: 0.75rem;
  padding-bottom: 1px;
}
.sheet-enter-active,
.sheet-leave-active {
  transition: transform var(--dur-slow) var(--ease);
}
.sheet-enter-from,
.sheet-leave-to {
  transform: translateY(100%);
}
</style>
