<script setup lang="ts">
/**
 * An open row's actions menu: a sheet over the row's details that fades and lifts in, and back out when closed. The
 * items are the default slot (`RowMenuItem`s). It fills its positioned ancestor, so give `class` a `top-*` to start it
 * under a header. The arrows move between the items (without also moving between rows).
 */
import { ref } from 'vue';

defineOptions({ inheritAttrs: false });

defineProps<{
  isOpen: boolean;
  /** The menu's accessible name, such as "Actions for Eurasian Blackbird". */
  label: string;
}>();

const ROW_STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const list = ref<HTMLElement>();

/** Arrows move between the items, wrapping at either end. */
function onItemKey(event: KeyboardEvent) {
  const delta = ROW_STEP_KEYS[event.key];
  if (!delta || !list.value) return;
  event.preventDefault();
  event.stopPropagation();
  const items = [...list.value.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const current = items.indexOf(document.activeElement as HTMLElement);
  items[(current + delta + items.length) % items.length]?.focus();
}
</script>

<template>
  <Transition name="menu">
    <div
      v-if="isOpen"
      v-bind="$attrs"
      class="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-surface-2"
      @keydown="onItemKey"
    >
      <div ref="list" role="menu" :aria-label="label" class="p-1">
        <slot />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.menu-enter-active,
.menu-leave-active {
  transition:
    opacity var(--dur-fast) var(--ease),
    transform var(--dur-fast) var(--ease);
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-0.25rem);
}
</style>
