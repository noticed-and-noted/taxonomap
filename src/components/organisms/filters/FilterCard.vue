<script setup lang="ts">
/**
 * Phones' filter summary, under the search while filters are set: one pill split between the count, which opens it,
 * and a cross that clears them all. Opened, the same pill grows into a card of the set values as 44 px tokens, each
 * with its own cross, Clear all beside the close chevron and Edit filters at the foot. A tap elsewhere or Escape closes
 * it, and that tap goes no further, so it never also picks a hex.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch, type Ref } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useDismiss } from '~/composables/useDismiss';
import { $activeFilterCount } from '~/lib/filter-groups';
import { clearFilters } from '~/stores/filters';
import { filtersText, removeKeepingFocus, useFilterTokens, type FilterToken } from './useFilterTokens';

const emit = defineEmits<{
  /** Edit filters: open the full Filters sheet. */
  edit: [];
}>();

const BODY_ID = 'filter-card-body';
const CARD_HEIGHT_VAR = '--filter-card-height';

const activeCount = useStore($activeFilterCount);
const { groupRows } = useFilterTokens();

const isOpen = ref(false);
const root = ref<HTMLElement>();
const toggle = ref<HTMLButtonElement>();
const closedRow = ref<HTMLElement>();
useDismiss(root, close, toggle);

// The last filter removed hides the card; it comes back closed.
watch(activeCount, (count) => {
  if (!count) isOpen.value = false;
});

/**
 * Calls `onResize` with the element's size whenever it changes, while it is in the page.
 * @param target The element to watch.
 * @param onResize Given the element, or null once it has gone.
 */
function watchSize(target: Ref<HTMLElement | undefined>, onResize: (element: HTMLElement | null) => void) {
  watch(target, (element, _previous, onCleanup) => {
    if (!element) return onResize(null);
    const observer = new ResizeObserver(() => onResize(element));
    observer.observe(element);
    onCleanup(() => observer.disconnect());
  });
}

/** The closed pill's width, measured, so it can grow to the open card's (CSS can't animate from an auto width). */
const closedWidth = ref(0);
watchSize(closedRow, (row) => {
  if (row) closedWidth.value = row.offsetWidth;
});

// The map's notes sit under the card, which changes height as it opens.
watchSize(root, (element) => {
  const rootStyle = document.documentElement.style;
  if (element) rootStyle.setProperty(CARD_HEIGHT_VAR, `${element.offsetHeight}px`);
  else rootStyle.removeProperty(CARD_HEIGHT_VAR);
});
const cardStyle = computed(() => (closedWidth.value ? { '--closed-width': `${closedWidth.value}px` } : {}));

/** Folds the card back into the pill. */
function close() {
  isOpen.value = false;
}

/** Opens the full Filters sheet in place of the card. */
function editFilters() {
  close();
  emit('edit');
}

/** Moves focus to the page, for when the button holding it goes with the whole card. */
const focusPage = () => document.getElementById('main')?.focus();

/** Removes a value, keeping the keyboard where it was in the card. */
function removeToken(token: FilterToken, event: Event) {
  void removeKeepingFocus(root, '.token-x', token.remove, event.currentTarget as HTMLButtonElement, focusPage);
}

/** Clears every filter, which folds the card away. */
function clearAll() {
  clearFilters();
  focusPage();
}
</script>

<template>
  <div v-if="activeCount" ref="root" class="filter-card">
    <!-- Takes the tap that closes the card, so it doesn't reach the map. -->
    <div v-if="isOpen" class="backdrop" aria-hidden="true" @click="close"></div>

    <section class="card" :class="{ 'is-open': isOpen }" :style="cardStyle" aria-label="Set filters">
      <div class="head">
        <span ref="closedRow" class="closed-row">
          <button
            ref="toggle"
            type="button"
            class="toggle tabular-nums"
            :aria-expanded="isOpen"
            :aria-controls="BODY_ID"
            :aria-label="filtersText(activeCount)"
            @click="isOpen = !isOpen"
          >
            Filters
            <span class="count">{{ activeCount }}</span>
            <UiIcon name="chevron-down" size="1rem" class="toggle-chevron closed-only" />
          </button>
          <span class="closed-only">
            <button type="button" class="head-btn" aria-label="Clear all filters" @click="clearAll">
              <UiIcon name="close" size="1.125rem" />
            </button>
          </span>
        </span>
        <span class="open-only">
          <button type="button" class="text-link" @click="clearAll">Clear all</button>
          <button type="button" class="head-btn" aria-label="Close filters" @click="close">
            <UiIcon name="chevron-down" size="1.125rem" class="rotate-180" />
          </button>
        </span>
      </div>

      <div :id="BODY_ID" class="body" :inert="!isOpen">
        <div class="body-inner">
          <div v-for="row in groupRows" :key="row.group.id" class="group">
            <p class="group-name">{{ row.group.label }}</p>
            <ul class="tokens">
              <li v-for="token in row.tokens" :key="token.id" class="token">
                <SkeletonBlock
                  v-if="token.isLoading"
                  width="5rem"
                  height="0.75rem"
                  rounded="full"
                  label="Loading taxon name"
                />
                <span v-else class="token-text" :class="{ 'sci-name': token.isScientific }">{{ token.text }}</span>
                <button
                  type="button"
                  class="token-x"
                  :aria-label="`Remove ${row.group.label} filter ${token.text}`"
                  @click="removeToken(token, $event)"
                >
                  <UiIcon name="close" size="1rem" />
                </button>
              </li>
            </ul>
          </div>
          <div class="foot">
            <button type="button" class="text-link" @click="editFilters">Edit filters</button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.filter-card {
  --open-width: calc(100vw - 2 * var(--header-gap));
  --card-motion: var(--dur-slow) var(--ease);

  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.backdrop {
  position: fixed;
  inset: 0;
}

/* One container, closed or open: it grows from the pill's width to the header's, then down to its contents. */
.card {
  position: relative;
  width: calc(var(--closed-width) + 2px);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  transition:
    width var(--card-motion),
    border-radius var(--card-motion);
}

/* Inside the buttons: the card clips anything drawn past its edge, which left only a stray bar of the ring. */
.card :focus-visible {
  outline-offset: -2px;
}

.card.is-open {
  width: var(--open-width);
  border-radius: var(--radius-lg);
}

/* As wide as the open card, so nothing in it reflows while it grows. */
.head {
  display: flex;
  align-items: center;
  width: calc(var(--open-width) - 2px);
  height: 2.25rem;
}

.closed-row {
  display: flex;
  flex-shrink: 0;
  align-items: center;
}

.toggle {
  display: flex;
  align-items: center;
  height: 2.25rem;
  gap: 8px;
  padding: 0 10px 0 14px;
  color: var(--text);
  font-size: 0.875rem;
  white-space: nowrap;
}

/* Neutral, not the accent: the pill only shows while filters are on, so it needs no colour to say so. */
.count {
  display: grid;
  place-items: center;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 6px;
  border-radius: var(--radius);
  background: var(--surface-3);
  color: var(--text);
  font-size: 0.75rem;
  font-weight: 500;
}

.head-btn {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.25rem;
  color: var(--text-muted);
}

.closed-only,
.open-only {
  display: flex;
  align-items: center;
  transition:
    opacity var(--dur-fast) var(--ease),
    visibility var(--dur-fast);
}

.open-only {
  margin-left: auto;
}

.toggle-chevron {
  color: var(--text-subtle);
}

/* A short rule, not the pill's full height, so the cross reads as its own button without cutting the pill in two. */
.closed-row > .closed-only::before {
  width: 1px;
  height: 1.125rem;
  background: var(--border);
  content: '';
}

.card.is-open .closed-only,
.card:not(.is-open) .open-only {
  visibility: hidden;
  opacity: 0;
}

.body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--card-motion);
}

.card.is-open .body {
  grid-template-rows: 1fr;
}

.body-inner {
  width: calc(var(--open-width) - 2px);
  min-height: 0;
  overflow: hidden;
}

.group {
  padding: 0.625rem 0.875rem 0.75rem;
  border-top: 1px solid var(--border);
}

.group-name {
  margin-bottom: 0.5rem;
  color: var(--text-subtle);
  font-size: 0.8125rem;
}

.tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.token {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  height: 2.75rem;
  padding-left: 0.875rem;
  border-radius: var(--radius);
  background: var(--surface-3);
  color: var(--text);
  font-size: 0.9375rem;
}

.token-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.token-x {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 2.75rem;
  height: 100%;
  color: var(--text-muted);
}

.foot {
  display: flex;
  justify-content: flex-end;
  padding: 0.125rem 0.875rem;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}

/* The house text link, as a button. */
.text-link {
  height: 2.75rem;
  color: var(--text);
  font-size: 0.9375rem;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}
</style>
