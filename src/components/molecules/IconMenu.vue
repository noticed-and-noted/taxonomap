<script setup lang="ts">
/**
 * An icon button that opens a popover under it, Raycast-style: the content in the default slot, then a footer of
 * key hints (`hints` slot). On opening, focus moves to the content's `[data-autofocus]` element. Escape, a press
 * outside or focus leaving closes it; the slot's `close` closes it from inside, focus back on the button.
 * A dot on the button marks a setting other than the default (`isActive`).
 */
import { nextTick, ref, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useDismiss } from '~/composables/useDismiss';

const props = defineProps<{
  /** The button's accessible name, such as "Sort records". */
  label: string;
  icon: 'sort' | 'filter';
  isActive?: boolean;
}>();

const root = ref<HTMLElement>();
const toggle = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();
const isOpen = ref(false);

useDismiss(root, () => (isOpen.value = false), toggle);

watch(isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  panel.value?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
});

/** Closes the popover, handing focus back to its button. */
function close() {
  isOpen.value = false;
  toggle.value?.focus();
}

/** Focus leaving the popover (Tab elsewhere) closes it. */
function onFocusOut(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node | null)) isOpen.value = false;
}
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button
      ref="toggle"
      type="button"
      class="relative grid size-8 place-items-center rounded-md text-subtle hover:bg-surface-3 hover:text-text"
      :class="{ 'bg-surface-3 text-text': isOpen || props.isActive }"
      :aria-label="label"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <UiIcon :name="icon" size="1.125rem" />
      <span
        v-if="isActive"
        class="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent"
        aria-hidden="true"
      ></span>
    </button>

    <div
      v-if="isOpen"
      ref="panel"
      class="absolute right-0 top-full z-30 mt-1.5 flex w-64 flex-col overflow-hidden rounded-lg border border-border-strong bg-surface-2 shadow-panel"
    >
      <slot :close="close" />
      <div
        class="flex h-8 shrink-0 items-center gap-3 border-t border-border px-2.5 text-[0.6875rem] text-subtle"
        aria-hidden="true"
      >
        <slot name="hints" />
      </div>
    </div>
  </div>
</template>
