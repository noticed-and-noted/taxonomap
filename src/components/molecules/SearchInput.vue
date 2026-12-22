<script setup lang="ts">
/**
 * The house search box: a text field with a leading icon, a spinner while results load and a
 * clear button. The browser's own clear button is hidden, as iOS Safari never draws it.
 * Attributes (id, placeholder, role, aria-*, listeners) go on the input; v-model is its text.
 * `bare` drops the box styling, for a field inside a pill that draws its own; the pill's padding
 * already insets the clear button, so it sits further out to match the leading icon's gap.
 * `strip` makes it a 52px raised (`--surface-2`) band across a panel, ruled off below: it reaches out over the panel's
 * 1rem side padding (`-mx-4`), so it belongs in a padded panel body. It stacks above its neighbours (z-20),
 * so a list that slides out from under it stays under it.
 * The `trailing` slot holds controls after the field, such as a list's sort and filter buttons.
 */
import { useTemplateRef } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useDelayedSpinner } from '~/composables/useDelayedSpinner';

defineOptions({ inheritAttrs: false });

const query = defineModel<string>({ required: true });

const {
  icon = 'search',
  loading = false,
  loadingLabel = 'Looking up species names',
  bare = false,
  strip = false,
} = defineProps<{
  icon?: 'search' | 'place' | 'none';
  loading?: boolean;
  loadingLabel?: string;
  bare?: boolean;
  strip?: boolean;
}>();

/** Where the spinner sits: clear of the clear button while there's text. */
function spinnerPlace() {
  if (strip) return query.value ? 'right-12' : 'right-4';
  return query.value ? 'right-9' : 'right-2.5';
}

/** The input's look: boxed, bare inside a pill, or a band across the panel. */
function inputLook() {
  if (strip)
    return 'strip h-13 bg-transparent pl-11 text-[0.9375rem] text-ellipsis placeholder:text-subtle disabled:opacity-60';
  if (bare) return 'bg-transparent text-sm';
  return 'rounded-md border border-border-strong bg-surface-2 py-1.5 text-sm placeholder:text-subtle disabled:opacity-60';
}

const input = useTemplateRef<HTMLInputElement>('input');

const isSpinning = useDelayedSpinner(() => loading);

defineExpose({ input });

/**
 * Clears as the browser's button does, so v-model and the caller's input listeners both see it. Focus goes back to
 * the box, which keeps a phone's keyboard up for the next search.
 */
function clear() {
  if (!input.value) return;
  input.value.value = '';
  input.value.dispatchEvent(new Event('input', { bubbles: true }));
  input.value.focus();
}
</script>

<template>
  <span
    class="relative flex items-center"
    :class="{ 'strip-band z-20 -mx-4 border-b border-border bg-surface-2': strip, 'pr-2': strip && $slots.trailing }"
  >
    <span class="relative block min-w-0 flex-1">
      <svg
        v-if="icon !== 'none'"
        class="search-icon pointer-events-none absolute top-1/2 -translate-y-1/2 text-subtle"
        :class="[
          strip ? 'left-4 size-[1.125rem]' : 'left-2.5 size-3.5',
          { 'opacity-60': $attrs.disabled !== undefined },
        ]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        :stroke-width="strip ? 1.7 : 2"
        aria-hidden="true"
      >
        <template v-if="icon === 'place'">
          <path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        </template>
        <template v-else>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </template>
      </svg>
      <input
        ref="input"
        v-model="query"
        type="search"
        enterkeyhint="search"
        autocorrect="off"
        autocapitalize="none"
        v-bind="$attrs"
        class="search-input w-full min-w-0"
        :class="[
          inputLook(),
          {
            'pl-8': icon !== 'none' && !strip,
            'pl-2.5': icon === 'none' && !bare,
            'spinner-room': isSpinning && query,
          },
        ]"
      />
      <Transition name="search-fade">
        <span
          v-if="isSpinning"
          class="pointer-events-none absolute top-1/2 size-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-border-strong border-t-accent motion-reduce:animate-none"
          :class="spinnerPlace()"
          aria-hidden="true"
        ></span>
      </Transition>
      <span class="sr-only" role="status">{{ isSpinning ? loadingLabel : '' }}</span>
      <Transition name="search-fade">
        <button
          v-if="query && !$attrs.disabled"
          type="button"
          class="absolute top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-muted after:absolute after:-inset-2 hover:text-text"
          :class="{ '-right-1': bare, 'right-3': strip, 'right-1': !bare && !strip }"
          aria-label="Clear search"
          @click="clear"
        >
          <UiIcon name="close" size="1rem" />
        </button>
      </Transition>
    </span>
    <span v-if="$slots.trailing" class="flex shrink-0 items-center gap-0.5"><slot name="trailing" /></span>
  </span>
</template>

<style scoped>
.search-input {
  padding-right: 2rem;
}

.search-input.spinner-room {
  padding-right: 3.5rem;
}

.search-input.strip {
  padding-right: 3rem;
}

.search-input.strip.spinner-room {
  padding-right: 4.5rem;
}

/* A ring around a full-width band shows only as two clipped lines, so the band marks the field's focus itself:
   a bar of the focus colour down its left edge, and the icon lights up. Its trailing buttons keep their own rings. */
.search-input.strip:focus-visible {
  outline: none;
}

/* 1px past each end, so the bar runs over the rule above the band (the row before's) and the band's own rule below. */
.strip-band::before {
  content: '';
  position: absolute;
  top: -1px;
  bottom: -1px;
  left: 0;
  width: 3px;
  background: var(--focus);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dur-fast) var(--ease);
}

.strip-band:has(.search-input:focus)::before {
  opacity: 1;
}

.strip-band:has(.search-input:focus) .search-icon {
  color: var(--text);
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

.search-fade-enter-active,
.search-fade-leave-active {
  transition: opacity var(--dur-fast) var(--ease);
}

.search-fade-enter-from,
.search-fade-leave-to {
  opacity: 0;
}
</style>
