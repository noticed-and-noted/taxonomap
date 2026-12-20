<script setup lang="ts">
/**
 * Mobile bottom sheet with three snap points (peek / half / full). Drag the
 * handle or header, buttons included (pointer events), or use the handle button / arrow keys to snap.
 */
import { computed, watch } from 'vue';

import { useSheetSnap } from '~/composables/useSheetSnap';

import PanelSubtitle from './PanelSubtitle.vue';

const props = defineProps<{
  title: string;
  open: boolean;
  closeLabel?: string | undefined;
  /** Small details after the title, the first muted and the rest fainter. */
  subtitle?: readonly string[] | undefined;
  /** The body neither pads nor scrolls: its content fills it and scrolls its own parts. */
  flush?: boolean;
}>();
/** `closed` fires once the sheet has slid away. */
const emit = defineEmits<{ close: []; closed: [] }>();

const SNAPS = [0.22, 0.55, 0.92] as const;
const HALF = 1;

const { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown } = useSheetSnap({
  snapCount: SNAPS.length,
  initial: HALF,
  heightAt: (index) => (SNAPS[index] ?? SNAPS[HALF]) * window.innerHeight,
  onDismiss: () => emit('close'),
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) snap.value = HALF;
  },
);

const height = computed(() => `calc(${(SNAPS[snap.value] ?? SNAPS[HALF]) * 100}dvh - ${dragOffset.value}px)`);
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
      class="bottom-sheet absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-lg border-t border-border bg-surface shadow-panel"
      :class="{ dragging: isDragging }"
      :style="{ height }"
      :aria-label="title"
    >
      <button
        type="button"
        class="handle-btn mx-auto flex w-full touch-none select-none justify-center pb-1 pt-2"
        :aria-label="`Resize panel (currently ${snapLabel})`"
        v-on="dragEvents"
        @click="onHandleClick"
        @keydown="onKey"
      >
        <span class="block h-1 w-10 rounded-full bg-border-strong"></span>
      </button>
      <header
        class="flex touch-none items-center justify-between gap-2 select-none border-b border-border px-4 pb-2"
        v-on="dragEvents"
      >
        <h2 class="flex min-w-0 items-baseline gap-2 font-display text-lg">
          <span class="truncate">{{ title }}</span>{{ ' ' }}
          <PanelSubtitle v-if="subtitle?.length" :parts="subtitle" />
        </h2>
        <slot name="actions" />
        <button
          type="button"
          class="grid size-11 place-items-center sm:size-8 rounded-md text-muted hover:bg-surface-2"
          :aria-label="closeLabel ?? 'Close panel'"
          @click="emit('close')"
        >
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <!-- Fixed above the scrolling body (e.g. tabs). -->
      <div v-if="$slots.top" class="px-4"><slot name="top" /></div>
      <div v-if="flush" class="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]"><slot /></div>
      <div
        v-else
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
      >
        <slot />
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.bottom-sheet {
  transition: height var(--dur) var(--ease);
}
.bottom-sheet.dragging {
  transition: none;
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
