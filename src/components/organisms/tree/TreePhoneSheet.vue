<script lang="ts">
/** The half-height sheet, its docked bar included, as a share of the page under the header. */
export const SHEET_HALF_SHARE = 0.55;
</script>

<script setup lang="ts">
/**
 * The Tree of Life's details on a phone held upright: a bar naming the picked group (the `bar` slot) that floats over
 * the foot of the page as the map's does, and a sheet that slides up from it. Tap the bar anywhere but its photo, or
 * drag it or the sheet, to open it to half or all of the page; open, the bar docks as the sheet's foot. Its height is `$treeSheetSnap`'s.
 */
import { useStore } from '@nanostores/vue';
import { computed, useTemplateRef, watch } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import TreeBackLink from '~/components/organisms/tree/TreeBackLink.vue';
import { useSheetSnap } from '~/composables/useSheetSnap';
import { $treeSheetSnap, TREE_SHEET } from '~/stores/tree';

/** Heights over the docked bar, lowest first, as CSS. The full sheet leaves a sliver of page under the header. */
const SNAP_HEIGHTS = [
  '0px',
  `calc(${SHEET_HALF_SHARE * 100}% - var(--tree-bar))`,
  'calc(100% - var(--tree-bar) - 0.5rem)',
];
const SNAP_NAMES = ['closed', 'half height', 'full height'];

const sheet = useTemplateRef<HTMLElement>('sheet');
const storedSnap = useStore($treeSheetSnap);

/** A snap's height in px, by the page the sheet sits in and the docked bar it stands on. */
function heightAt(index: number) {
  const page = sheet.value?.parentElement;
  if (!sheet.value || !page || index === TREE_SHEET.closed) return 0;
  const barHeight = Number.parseFloat(getComputedStyle(sheet.value).bottom);
  return page.clientHeight * (index === TREE_SHEET.half ? SHEET_HALF_SHARE : 1) - barHeight;
}

const { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown } = useSheetSnap({
  snapCount: SNAP_HEIGHTS.length,
  initial: storedSnap.value,
  heightAt,
});
watch(snap, (next) => $treeSheetSnap.set(next));
watch(storedSnap, (next) => (snap.value = next));

const isOpen = computed(() => snap.value !== TREE_SHEET.closed);
/** The sheet shows from the first pixel of a drag, so it is there as it opens. */
const isShown = computed(() => isOpen.value || isDragging.value);
const height = computed(() => `calc(${SNAP_HEIGHTS[snap.value]} - ${dragOffset.value}px)`);

/** The bar: opens the sheet to half height, or closes it from either. */
function toggle() {
  snap.value = isOpen.value ? TREE_SHEET.closed : TREE_SHEET.half;
}
</script>

<template>
  <section
    id="tree-sheet"
    ref="sheet"
    class="tree-sheet"
    :class="{ shown: isShown, dragging: isDragging }"
    :style="{ height }"
    :inert="!isShown"
    aria-label="Details"
    v-on="dragEvents"
  >
    <button
      type="button"
      class="flex w-full shrink-0 justify-center pt-2 pb-2"
      :aria-label="`Resize panel (currently ${SNAP_NAMES[snap]})`"
      @click="onHandleClick"
      @keydown="onKeydown"
    >
      <span class="block h-1 w-10 rounded-full bg-border-strong"></span>
    </button>
    <!-- Holds the sort menu's layer, which is fixed, under the handle. -->
    <div class="flex min-h-0 flex-1 flex-col [contain:layout]"><slot /></div>
  </section>

  <TreeBackLink :is-docked="isShown" />

  <!-- The button covers the whole bar, under only the photo's own (TreePhoneBar). The drag is the wrapper's, which takes
       the pointer from the buttons, so letting go of one is never a tap. -->
  <div class="tree-bar" :class="{ docked: isShown }" v-on="dragEvents">
    <slot name="bar" :is-docked="isShown" />
    <UiIcon name="chevron-down" size="1.125rem" class="chevron text-subtle" :class="{ up: !isOpen }" />
    <button
      type="button"
      class="absolute inset-0 rounded-[inherit]"
      aria-label="Details"
      :aria-expanded="isOpen"
      aria-controls="tree-sheet"
      @click="toggle"
    ></button>
  </div>
</template>

<style scoped>
/* The sheet opens from the docked bar's top edge. --tree-bar, its height, is TreePhoneLayout's, which
   keeps the chart clear of it. */
.tree-sheet {
  position: absolute;
  inset: auto 0 var(--tree-bar);
  z-index: 20;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  visibility: hidden;
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  background: var(--surface);
  box-shadow:
    var(--shadow),
    inset 0 1px 0 var(--border);
  /* The browser pans only the list; everywhere else a finger drags the sheet. */
  touch-action: none;
  transition:
    height var(--dur) var(--ease),
    visibility 0s var(--dur);
}

.tree-sheet.shown {
  visibility: visible;
  transition: height var(--dur) var(--ease);
}

.tree-sheet.dragging {
  transition: none;
}

/* Floating, the map's own bar: a pill clear of the page's edges and the home indicator. */
.tree-bar {
  position: absolute;
  right: var(--header-gap);
  bottom: max(0.75rem, env(safe-area-inset-bottom));
  left: calc(var(--header-gap) + var(--back-room));
  z-index: 21;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 3.5rem;
  padding: 0 1.25rem 0 0.5rem;
  border: 1px solid var(--border);
  border-radius: 1.75rem;
  background: var(--surface);
  box-shadow: var(--shadow);
  touch-action: none;
  transition-duration: var(--dur);
  transition-property: right, bottom, left, height, padding, border-radius, background-color;
  transition-timing-function: var(--ease);
}

/* Docked, the sheet's foot: its photo and chevron in line with the list's. */
.tree-bar.docked {
  right: 0;
  bottom: 0;
  left: 0;
  height: var(--tree-bar);
  padding: 0 0.75rem env(safe-area-inset-bottom) max(1rem, var(--back-room));
  border-width: 1px 0 0;
  border-radius: 0;
  background: var(--surface-2);
  box-shadow: none;
}

.chevron {
  transition: transform var(--dur-fast) var(--ease);
}

.chevron.up {
  transform: rotate(180deg);
}
</style>
