<script setup lang="ts">
/**
 * A small "i" button that shows a short explanation beside it: on hover or focus, or a tap on phones, and gone on
 * Escape, a tap elsewhere or moving away. The explanation is the default slot. It opens below the button and runs right
 * from it, unless `above` or `alignEnd` says otherwise (near a panel's foot or right edge, so it isn't cut off).
 */
import { onBeforeUnmount, ref, useId } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';

withDefaults(defineProps<{ label: string; above?: boolean; alignEnd?: boolean }>(), {
  above: false,
  alignEnd: false,
});

const isOpen = ref(false);
const tipId = useId();
const root = ref<HTMLElement>();

/** A press outside closes it. */
function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close();
}

function open() {
  if (isOpen.value) return;
  isOpen.value = true;
  document.addEventListener('pointerdown', onDocumentPointer);
}

function close() {
  isOpen.value = false;
  document.removeEventListener('pointerdown', onDocumentPointer);
}

/** How the press on the button began: its pointer, and whether the tip was open then. */
let press = { isMouse: false, wasOpen: false };

function onPointerDown(event: PointerEvent) {
  press = { isMouse: event.pointerType === 'mouse', wasOpen: isOpen.value };
}

/**
 * A mouse click only opens, as the hover before it has opened the tip already; a tap toggles from how the tip stood
 * before it, as its own hover and focus open it before its click lands; a keyboard press toggles.
 */
function onClick(event: MouseEvent) {
  const isKeyboard = event.detail === 0;
  if (!isKeyboard && press.isMouse) return open();
  if (isKeyboard ? isOpen.value : press.wasOpen) close();
  else open();
}

onBeforeUnmount(close);
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex"
    @mouseenter="open"
    @mouseleave="close"
    @focusin="open"
    @focusout="close"
    @keydown.esc="close"
  >
    <button
      type="button"
      class="info-button grid size-6 place-items-center rounded-full text-subtle hover:text-text"
      :aria-label="label"
      :aria-describedby="isOpen ? tipId : undefined"
      :aria-expanded="isOpen"
      @pointerdown="onPointerDown"
      @click="onClick"
    >
      <UiIcon name="info" />
    </button>
    <span
      v-show="isOpen"
      :id="tipId"
      role="tooltip"
      class="tip absolute z-10 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-border-strong bg-surface-3 px-3 py-2.5 text-[0.8125rem] leading-normal font-normal whitespace-normal text-text shadow-panel"
      :class="[above ? 'bottom-full mb-1' : 'top-full mt-1', alignEnd ? '-right-2' : '-left-2']"
    >
      <slot />
    </span>
  </span>
</template>

<style scoped>
.info-button:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
/* Spans the gap to the button, so the pointer can reach a link in the tip without leaving and closing it. */
.tip::before {
  content: '';
  position: absolute;
  inset: -0.375rem 0;
  /* Under the tip's own text, so it never covers a link in it. */
  z-index: -1;
}
@media (pointer: coarse) {
  .info-button {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
