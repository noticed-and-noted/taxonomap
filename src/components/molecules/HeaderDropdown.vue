<script setup lang="ts" generic="Value extends string">
/**
 * A header pill that opens a menu of options below it: hover with a mouse, or a click, tap or the keyboard (see
 * useHoverMenu). The trigger's content is the `trigger` slot, followed by a chevron; each option is a row of its
 * icon in a tile, name and optional line on what it is, the picked one marked by its tile filled in accent and its name in accent.
 * With `hasArrows` each row ends in an arrow on phones; with `isFullWidthOnPhones` the menu spans the screen under the header on phones.
 * The menu is a small palette: `--surface` (as the search bar) on a `--border-strong` hairline, its full-width rows lifting to `--surface-3`.
 */
import { useTemplateRef } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import { useHoverMenu } from '~/composables/useHoverMenu';

export interface DropdownOption<OptionValue extends string> {
  value: OptionValue;
  label: string;
  /** 24×24 stroke path. */
  icon: string;
  /** One line under the name, in a smaller, quieter face. */
  description?: string;
}

const props = withDefaults(
  defineProps<{
    /** The trigger's accessible name, saying what is picked and that it changes. */
    label: string;
    /** The menu's id, unique on the page. */
    menuId: string;
    options: readonly DropdownOption<Value>[];
    /** Which edge of the trigger the menu lines up with. */
    align?: 'start' | 'end';
    /** Ends each row in an arrow, on phones only. */
    hasArrows?: boolean;
    /** On phones the menu spans the screen's width instead of hanging from the trigger. */
    isFullWidthOnPhones?: boolean;
  }>(),
  { align: 'start', hasArrows: false, isFullWidthOnPhones: false },
);
const selected = defineModel<Value>({ required: true });

const root = useTemplateRef<HTMLElement>('root');
const trigger = useTemplateRef<HTMLButtonElement>('trigger');
const { isOpen, rootEvents, triggerEvents, closeToTrigger } = useHoverMenu(root, trigger);

/** Picks an option and closes the menu. */
function pick(value: Value) {
  selected.value = value;
  closeToTrigger();
}

/** The id of an option's description, which describes its row to screen readers. */
const descriptionId = (value: Value) => `${props.menuId}-${value}-description`;
</script>

<template>
  <div ref="root" class="header-dropdown" v-on="rootEvents">
    <button
      ref="trigger"
      type="button"
      class="trigger"
      :aria-expanded="isOpen"
      :aria-controls="menuId"
      :aria-label="label"
      v-on="triggerEvents"
    >
      <slot name="trigger" />
      <svg
        viewBox="0 0 24 24"
        class="chevron size-3.5"
        :class="{ open: isOpen }"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <Transition name="menu">
      <div v-show="isOpen" class="menu-gap" :class="[align, { 'full-on-phones': isFullWidthOnPhones }]">
        <ul :id="menuId" class="menu overscroll-contain">
          <li v-for="option in options" :key="option.value">
            <button
              type="button"
              class="row"
              :class="{ on: option.value === selected }"
              :aria-current="option.value === selected"
              :aria-describedby="option.description ? descriptionId(option.value) : undefined"
              @click="pick(option.value)"
            >
              <span class="row-icon">
                <svg
                  viewBox="0 0 24 24"
                  class="size-[1.125rem]"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  aria-hidden="true"
                >
                  <path :d="option.icon" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <span class="row-label">{{ option.label }}</span>
              <span
                v-if="option.description"
                :id="descriptionId(option.value)"
                class="row-description"
                aria-hidden="true"
                >{{ option.description }}</span
              >
              <UiIcon v-if="hasArrows" name="arrow-right" size="1rem" class="row-arrow" />
            </button>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.header-dropdown {
  position: relative;
  height: var(--header-height);
}

/* A header pill like the search beside it; the accent is kept for the menu's picked row. */
.trigger {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  height: 100%;
  padding: 0 0.625rem 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text);
  font-size: 0.875rem;
  white-space: nowrap;
  transition: background var(--dur-fast) var(--ease);
}

.trigger:hover,
.trigger[aria-expanded='true'] {
  background: var(--surface-2);
}

.chevron {
  transition: transform var(--dur-fast) var(--ease);
}

.chevron.open {
  transform: rotate(180deg);
}

/* The 6px gap is padding, not an offset, so a mouse crossing it to the menu never leaves the dropdown. */
.menu-gap {
  position: absolute;
  top: 100%;
  z-index: 25;
  padding-top: 6px;
}

.menu-gap.start {
  left: 0;
}

.menu-gap.end {
  right: 0;
}

/* Fixed to the screen, lined up with the header's pills, so it is as wide as the header whichever pill opened it. */
@media (max-width: 639.98px) {
  .menu-gap.full-on-phones {
    position: fixed;
    top: calc(var(--header-offset) + 6px);
    right: var(--header-gap);
    left: var(--header-gap);
    padding-top: 0;
  }

  .full-on-phones .menu {
    width: 100%;
  }
}

.menu {
  display: flex;
  flex-direction: column;
  width: max-content;
  min-width: 18rem;
  max-width: 28rem;
  padding: 0.375rem 0;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.row {
  display: grid;
  grid-template-columns: 2rem 1fr;
  column-gap: 0.625rem;
  align-items: center;
  width: 100%;
  min-height: 3rem;
  padding: 0.375rem 0.875rem;
  color: var(--text-muted);
  outline-offset: -2px;
  text-align: left;
  transition:
    background var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.row:hover {
  background: var(--surface-3);
  color: var(--text);
}

.row.on {
  color: var(--text);
}

/* A tile on every row keeps the names in line; only the picked one's is filled. */
.row-icon {
  display: grid;
  grid-row: span 2;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius);
  background: var(--surface-3);
}

.row:hover .row-icon {
  background: var(--border);
}

.row.on .row-icon {
  background: var(--accent);
  color: var(--accent-contrast);
}

.row-label {
  font-size: 0.875rem;
  font-weight: 500;
}

/* A little of the text colour keeps Rust at AA on paper, hover fill included. */
.row.on .row-label {
  color: color-mix(in srgb, var(--accent) 85%, var(--text));
}

.row:has(.row-arrow) {
  grid-template-columns: 2rem 1fr auto;
}

.row-arrow {
  grid-column: 3;
  grid-row: 1 / span 2;
  color: var(--text-subtle);
}

/* The menu hangs from its trigger on desktop, so the arrows only earn their place on the full-width phone menu. */
@media (min-width: 640px) {
  .row:has(.row-arrow) {
    grid-template-columns: 2rem 1fr;
  }

  .row-arrow {
    display: none;
  }
}

.row-description {
  grid-column: 2;
  color: var(--text-subtle);
  font-size: 0.75rem;
}

/* Hidden the moment it closes, or the selection would be seen moving after a pick. */
.menu-leave-active {
  display: none;
}

.menu-enter-active {
  transition:
    opacity var(--dur-fast) var(--ease),
    transform var(--dur-fast) var(--ease);
}

.menu-enter-from {
  opacity: 0;
  transform: translateY(-0.25rem);
}
</style>
