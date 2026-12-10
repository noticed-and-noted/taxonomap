<script setup lang="ts" generic="Value extends string">
/**
 * A header pill that opens a menu of options below it: hover with a mouse, or a click, tap or the keyboard (see
 * useHoverMenu). The trigger's content is the `trigger` slot, followed by a chevron; each option is a row of its
 * icon, name and optional line on what it is, the picked one in the house selected state.
 */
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
  }>(),
  { align: 'start' },
);
const selected = defineModel<Value>({ required: true });

const { isOpen, root, trigger, rootEvents, triggerEvents, closeToTrigger } = useHoverMenu();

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
      <div v-show="isOpen" class="menu-gap" :class="align">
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
              <svg
                viewBox="0 0 24 24"
                class="row-icon size-5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                aria-hidden="true"
              >
                <path :d="option.icon" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span class="row-label">{{ option.label }}</span>
              <span
                v-if="option.description"
                :id="descriptionId(option.value)"
                class="row-description"
                aria-hidden="true"
                >{{ option.description }}</span
              >
              <span v-if="option.value === selected" class="selected" aria-hidden="true">Selected</span>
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
  color: var(--text-muted);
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

.menu {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  width: 17rem;
  padding: 0.25rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.row {
  position: relative;
  display: grid;
  grid-template-columns: 1.25rem 1fr;
  column-gap: 0.625rem;
  align-items: center;
  width: 100%;
  min-height: 2.5rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid transparent;
  border-radius: var(--radius);
  color: var(--text-muted);
  text-align: left;
  transition:
    background var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.row:hover {
  background: var(--surface-2);
  color: var(--text);
}

/* The house selected state: an accent edge on the accent tint, with a small "Selected" label. */
.row.on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}

.row-icon {
  grid-row: span 2;
}

.row.on .row-icon {
  color: var(--accent);
}

.row-label {
  font-size: 0.875rem;
  font-weight: 500;
}

.row-description {
  grid-column: 2;
  color: var(--text-subtle);
  font-size: 0.75rem;
}

/* Plain accent on the tint is 4.3:1 on paper, so the label takes in a little of the text colour. */
.selected {
  position: absolute;
  top: 0.5rem;
  right: 0.625rem;
  color: color-mix(in srgb, var(--accent) 85%, var(--text));
  font-size: 0.6875rem;
  font-weight: 500;
}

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
