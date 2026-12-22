<script setup lang="ts">
/**
 * An icon button that opens a popover under it, Raycast-style: the content in the default slot, then a footer of
 * key hints (`hints` slot). On opening, focus moves to the content's `[data-autofocus]` element. Escape, a press
 * outside or focus leaving closes it; the slot's `close` closes it from inside, focus back on the button.
 * The popover itself takes focus (`tabindex`), so a press on a chart or label in it doesn't count as focus leaving.
 * Turning `disabled` on closes it: the list it acts on is reloading, for another cell.
 * A dot on the button marks a setting other than the default (`isActive`); the fill marks only an open popover. With `text` the button names the setting
 * with a chevron instead of an icon (Near me's "5 km"). It emits `open` as it opens, so content can load then.
 * Below the side panel's width it opens as a layer over the whole results panel instead, titled with `label` and closed
 * by Done (or Escape) alone, not a press outside; there the touch screen's keyboard stays down until the search box is
 * tapped, and the key hints are hidden.
 * The layer is `fixed` but fills the results panel or the phone sheet under its handle, not the screen, as both contain layout.
 */
import { nextTick, ref, watch } from 'vue';
import { SHEET_QUERY, TOUCH_QUERY } from '~/lib/breakpoints';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useDismiss } from '~/composables/useDismiss';

const props = defineProps<{
  /** The button's accessible name, such as "Sort records". */
  label: string;
  icon?: 'sort' | 'filter' | 'sliders';
  /** The setting's name, shown in place of the icon. */
  text?: string;
  isActive?: boolean;
  /** A form rather than a list of options (Analyse's settings): a wider popover. */
  isWide?: boolean;
  /** Greyed out and inert, as while the list it acts on loads. */
  disabled?: boolean;
}>();
const emit = defineEmits<{ open: [] }>();

const root = ref<HTMLElement>();
const toggle = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();
const done = ref<HTMLButtonElement>();
const isOpen = ref(false);

/** Below the side panel's width the popover is a layer (`max-md:` in the template), which only Done closes. */
const isLayer = () => window.matchMedia(SHEET_QUERY).matches;

useDismiss(root, () => (isOpen.value = false), toggle, isLayer);

// Sync, so a load that starts and ends within one tick (a cached cell) still closes it.
watch(
  () => props.disabled,
  (isDisabled) => isDisabled && (isOpen.value = false),
  { flush: 'sync' },
);

watch(isOpen, async (open) => {
  if (!open) return;
  emit('open');
  await nextTick();
  // Focusing the search box on a touch screen would raise the keyboard over the choices.
  const isTouch = window.matchMedia(TOUCH_QUERY).matches;
  const target = isTouch ? done.value : panel.value?.querySelector<HTMLElement>('[data-autofocus]');
  target?.focus();
});

/** Closes the popover, handing focus back to its button. */
function close() {
  isOpen.value = false;
  toggle.value?.focus();
}

/** Focus leaving the popover (Tab elsewhere) closes it, unless it is a layer. */
function onFocusOut(event: FocusEvent) {
  if (isLayer()) return;
  if (!root.value?.contains(event.relatedTarget as Node | null)) isOpen.value = false;
}
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button
      ref="toggle"
      type="button"
      class="relative grid h-8 place-items-center rounded-md max-md:h-11 text-subtle enabled:hover:bg-surface-3 enabled:hover:text-text disabled:opacity-60"
      :class="[
        text ? 'grid-flow-col gap-1 pl-2.5 pr-1.5 text-[0.8125rem] text-muted' : 'size-8 max-md:size-11',
        { 'bg-surface-3 text-text': isOpen, 'text-text': props.isActive },
      ]"
      :aria-label="label"
      :aria-expanded="isOpen"
      :disabled="disabled"
      @click="isOpen = !isOpen"
    >
      <template v-if="text">
        {{ text }}
        <UiIcon name="chevron-down" size="0.875rem" />
      </template>
      <UiIcon v-else-if="icon" :name="icon" size="1.125rem" />
      <span
        v-if="isActive"
        class="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent"
        aria-hidden="true"
      ></span>
    </button>

    <div
      v-if="isOpen"
      ref="panel"
      tabindex="-1"
      class="absolute right-0 top-full z-30 mt-1.5 flex flex-col overflow-hidden rounded-lg border border-border-strong bg-surface-2 shadow-panel max-md:fixed max-md:inset-0 max-md:mt-0 max-md:w-auto max-md:rounded-none max-md:border-0 max-md:bg-surface max-md:shadow-none"
      :class="isWide ? 'w-80' : 'w-64'"
      :aria-label="label"
      role="dialog"
    >
      <div class="flex h-14 shrink-0 items-center gap-2 border-b border-border pl-4 pr-2 md:hidden">
        <p class="flex-1 truncate font-medium">{{ label }}</p>
        <button ref="done" type="button" class="h-11 rounded-md px-3.5 font-medium text-accent" @click="close">
          Done
        </button>
      </div>
      <slot :close="close" />
      <div
        class="flex h-8 shrink-0 items-center gap-3 border-t border-border px-2.5 text-[0.6875rem] text-subtle pointer-coarse:hidden"
        aria-hidden="true"
      >
        <slot name="hints" />
      </div>
    </div>
  </div>
</template>
