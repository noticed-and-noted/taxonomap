<script lang="ts">
/** The bar's height: the handle and a 56px photo with its padding. */
export const SHEET_BAR_PX = 104;
/** The half-height snap, as a share of the page under the header. */
export const SHEET_HALF_SHARE = 0.55;
</script>

<script setup lang="ts">
/**
 * The Tree of Life's details on phones: a sheet along the foot of the page whose bar (the `summary` slot) always
 * names the picked group. Drag the handle or the bar, tap the handle, or use the chevron to raise it to half or full
 * height, showing the default slot (links and sub-groups) under the bar. It never closes: its lowest snap is the bar.
 */
import { computed, useTemplateRef, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useSheetSnap } from '~/composables/useSheetSnap';

defineProps<{ label: string }>();
/** 0 is the bar alone, 1 half the page, 2 all of it. */
const snapModel = defineModel<number>('snap', { default: 0 });

/** Snap heights, lowest first, as shares of the page under the header (the bar alone is a fixed height). */
const SNAP_SHARES = [null, SHEET_HALF_SHARE, 1] as const;
const BAR = 0;
const HALF = 1;

const sheet = useTemplateRef<HTMLElement>('sheet');

/** A snap's height in px, measured against the page the sheet sits in. */
function heightAt(index: number) {
  const share = SNAP_SHARES[index];
  if (!share) return SHEET_BAR_PX;
  return share * (sheet.value?.parentElement?.clientHeight ?? window.innerHeight);
}

const { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown } = useSheetSnap({
  snapCount: SNAP_SHARES.length,
  initial: snapModel.value,
  heightAt,
});

watch(snap, (next) => (snapModel.value = next));
watch(snapModel, (next) => (snap.value = next));

const isRaised = computed(() => snap.value !== BAR);
/** The details show while raised, and from the first pixel of a drag, so they are there as the sheet opens. */
const isContentShown = computed(() => isRaised.value || isDragging.value);
const height = computed(() => {
  const share = SNAP_SHARES[snap.value];
  const base = share ? `${share * 100}%` : `${SHEET_BAR_PX}px`;
  return `calc(${base} - ${dragOffset.value}px)`;
});
const snapLabel = computed(() => ['collapsed', 'half height', 'full height'][snap.value]);

/** The chevron: up from the bar to half height, and back down from either height. */
function toggle() {
  snap.value = isRaised.value ? BAR : HALF;
}
</script>

<template>
  <section
    ref="sheet"
    class="tree-sheet absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-lg border-t border-border bg-surface shadow-panel"
    :class="{ dragging: isDragging }"
    :style="{ height }"
    :aria-label="label"
  >
    <button
      type="button"
      class="flex w-full shrink-0 touch-none justify-center pb-1 pt-2"
      :aria-label="`Resize panel (currently ${snapLabel})`"
      v-on="dragEvents"
      @click="onHandleClick"
      @keydown="onKeydown"
    >
      <span class="block h-1 w-10 rounded-full bg-border-strong"></span>
    </button>
    <div class="flex shrink-0 touch-none items-center gap-2 px-4 pb-3 pt-1" v-on="dragEvents">
      <div class="min-w-0 flex-1" aria-live="polite"><slot name="summary" /></div>
      <button
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-md text-subtle hover:bg-surface-2"
        :aria-label="isRaised ? 'Hide details' : 'Show details'"
        :aria-expanded="isRaised"
        @pointerdown.stop
        @click="toggle"
      >
        <UiIcon name="chevron-down" :size="20" class="chevron" :class="{ up: !isRaised }" />
      </button>
    </div>
    <div
      class="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      :class="{ invisible: !isContentShown }"
      :inert="!isContentShown"
    >
      <slot />
    </div>
  </section>
</template>

<style scoped>
.tree-sheet {
  transition: height var(--dur) var(--ease);
}

.tree-sheet.dragging {
  transition: none;
}

.chevron {
  transition: transform var(--dur-fast) var(--ease);
}

.chevron.up {
  transform: rotate(180deg);
}
</style>
