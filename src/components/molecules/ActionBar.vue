<script lang="ts">
/** One thing the bar can do to what's selected. */
export interface BarAction {
  label: string;
  run: () => void;
  /** The key that does it from the list, shown beside it. */
  keyHint?: string;
}
</script>

<script setup lang="ts">
/**
 * A bar along the foot of a panel: the main action for what's selected, and a menu of every action,
 * opened by its button (or by the panel's ⌘K / Ctrl+K, through `menuOpen`). The menu moves with the
 * arrow keys, and Escape or a click elsewhere closes it. With nothing selected the bar stays, its
 * buttons off, and says how to pick something.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';

const props = defineProps<{
  /** What the actions act on, named at the top of the menu; null when nothing is selected. */
  subject: string | null;
  primary: BarAction | null;
  /** The menu's other actions, after the main one. */
  actions: readonly BarAction[];
  /** Shown while nothing is selected, saying how to pick something. */
  emptyHint: string;
}>();
const isMenuOpen = defineModel<boolean>('menuOpen', { default: false });

const MENU_STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
/** The main action's label while nothing is selected, so the bar keeps its shape. */
const IDLE_PRIMARY_LABEL = 'Show on map';

const menu = ref<HTMLElement>();
const toggle = ref<HTMLButtonElement>();
const menuActions = computed(() => (props.primary ? [props.primary, ...props.actions] : []));
/** ⌘K on Apple devices, Ctrl K elsewhere; known once the page runs in a browser. */
const menuShortcut = ref('Ctrl K');
onMounted(() => {
  if (/Mac|iPhone|iPad/.test(navigator.platform)) menuShortcut.value = '⌘K';
});

/** The menu's items, in order. */
function menuItems(): HTMLButtonElement[] {
  return [...(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
}

// Nothing left to act on (another cell, another tab): the menu has nothing to offer.
watch(
  () => props.subject,
  (subject) => subject === null && (isMenuOpen.value = false),
);

// An opened menu takes focus, so the arrow keys and Escape work at once.
watch(isMenuOpen, async (isOpen) => {
  if (!isOpen) return;
  await nextTick();
  menuItems()[0]?.focus();
});

/** Runs an action and closes the menu. */
function runAction(action: BarAction) {
  isMenuOpen.value = false;
  action.run();
}

/** Closes the menu, handing focus back to its button. */
function closeMenu() {
  isMenuOpen.value = false;
  toggle.value?.focus();
}

/** Arrows move between items, wrapping at either end; Escape closes. */
function onMenuKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation();
    closeMenu();
    return;
  }
  const delta = MENU_STEP_KEYS[event.key];
  if (!delta) return;
  event.preventDefault();
  const items = menuItems();
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  items[(current + delta + items.length) % items.length]?.focus();
}

/** Focus leaving the menu (a click or Tab elsewhere) closes it. */
function onMenuFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null;
  if (next && (menu.value?.contains(next) || toggle.value?.contains(next))) return;
  isMenuOpen.value = false;
}
</script>

<template>
  <div class="action-bar relative flex items-center justify-end gap-1 border-t border-border bg-surface-2 px-2 py-1.5">
    <span v-if="!subject" class="mr-auto truncate pl-2 text-xs text-subtle">{{ emptyHint }}</span>
    <div
      v-if="isMenuOpen && subject"
      ref="menu"
      role="menu"
      :aria-label="`Actions for ${subject}`"
      class="absolute bottom-full right-2 z-30 mb-2 w-64 rounded-lg border border-border-strong bg-surface-2 p-1.5 shadow-panel"
      @keydown="onMenuKey"
      @focusout="onMenuFocusOut"
    >
      <p class="mb-1 truncate border-b border-border px-2 pb-2 pt-1 text-sm font-medium">{{ subject }}</p>
      <button
        v-for="action in menuActions"
        :key="action.label"
        type="button"
        role="menuitem"
        class="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-surface-3 focus-visible:bg-surface-3"
        @click="runAction(action)"
      >
        <span class="flex-1">{{ action.label }}</span>
        <KeyHint v-if="action.keyHint" :keys="action.keyHint" />
      </button>
    </div>

    <button
      type="button"
      class="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs enabled:hover:bg-surface-3 disabled:text-subtle"
      :disabled="!primary"
      @click="primary?.run()"
    >
      {{ primary?.label ?? IDLE_PRIMARY_LABEL }}<KeyHint v-if="primary?.keyHint" :keys="primary.keyHint" />
    </button>
    <span class="h-4 w-px bg-border-strong" aria-hidden="true"></span>
    <button
      ref="toggle"
      type="button"
      class="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs enabled:hover:bg-surface-3 disabled:text-subtle"
      :class="{ 'bg-surface-3': isMenuOpen }"
      :disabled="!subject"
      aria-haspopup="menu"
      :aria-expanded="isMenuOpen"
      @click="isMenuOpen = !isMenuOpen"
    >
      Actions<KeyHint :keys="menuShortcut" />
    </button>
  </div>
</template>
