<script setup lang="ts">
/**
 * A slim pill under the search bar, shown only while filters are set: the records the map shows, a link-like button
 * that lists the filters, and a cross that clears them all. The list is a dense grid, a line per group of its name
 * and its values as tokens, each with a cross that removes just that value, then Clear all. A press elsewhere or
 * Escape closes it.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useDismiss } from '~/composables/useDismiss';
import { $activeFilterCount, FILTER_GROUPS, type FilterGroupId } from '~/lib/filter-groups';
import { compact } from '~/lib/format';
import { $filterPills, clearFilters } from '~/stores/filters';
import { $taxa, removeTaxon } from '~/stores/taxon';

defineProps<{
  /** The records the mode shows, or null while they are counted. */
  total: number | null;
  /** Whether there is a count to show or one on its way; false hides it, as when the count failed. */
  hasCount: boolean;
}>();

/** One removable value in the list: a taxon or a filter pill. */
interface FilterToken {
  id: string;
  text: string;
  /** A scientific name, set in italic. */
  isScientific: boolean;
  /** A taxon whose names are still being looked up. */
  isLoading: boolean;
  remove: () => void;
}

const LIST_ID = 'filter-summary-list';

const taxa = useStore($taxa);
const pills = useStore($filterPills);
const activeCount = useStore($activeFilterCount);

const isOpen = ref(false);
const root = ref<HTMLElement>();
const toggle = ref<HTMLButtonElement>();
useDismiss(root, () => (isOpen.value = false), toggle);

// The last filter removed hides the pill; it comes back closed.
watch(activeCount, (count) => {
  if (!count) isOpen.value = false;
});

/** Moves focus to the page, for when the button holding it goes with the whole summary. */
const focusPage = () => document.getElementById('main')?.focus();

/** Removes a value, then focuses the cross that takes its place, so the keyboard stays where it was in the list. */
async function removeToken(token: FilterToken, event: Event) {
  const crosses = () => [...(root.value?.querySelectorAll<HTMLButtonElement>('.token-x') ?? [])];
  const position = crosses().indexOf(event.currentTarget as HTMLButtonElement);
  token.remove();
  await nextTick();

  const remaining = crosses();
  const successor = remaining[position] ?? remaining.at(-1);
  if (successor) successor.focus();
  else focusPage();
}

/** Clears every filter, which takes the summary away. */
function clearAll() {
  clearFilters();
  focusPage();
}

/** The taxa picked, as What's first tokens. */
const taxonTokens = computed<FilterToken[]>(() =>
  taxa.value.map((taxon) => ({
    id: `taxon-${taxon.key}`,
    text: taxon.commonName ?? taxon.scientificName,
    isScientific: !taxon.commonName,
    isLoading: Boolean(taxon.loading),
    remove: () => removeTaxon(taxon.key),
  })),
);

/** A group's tokens: its taxa (What only), then its filter pills. */
function tokensIn(group: FilterGroupId): FilterToken[] {
  const groupPills = pills.value
    .filter((pill) => pill.group === group)
    .map((pill) => ({ id: pill.id, text: pill.text, isScientific: false, isLoading: false, remove: pill.clear }));
  return group === 'what' ? [...taxonTokens.value, ...groupPills] : groupPills;
}

/** A line per group with something set, in the rail's order. */
const groupRows = computed(() =>
  FILTER_GROUPS.map((group) => ({ group, tokens: tokensIn(group.id) })).filter((row) => row.tokens.length),
);

/** "1 record" or "12,480 records". */
const recordsText = (total: number) => `${compact(total)} ${total === 1 ? 'record' : 'records'}`;

/** "1 filter" or "5 filters". */
const filtersText = (count: number) => `${count} ${count === 1 ? 'filter' : 'filters'}`;
</script>

<template>
  <div v-if="activeCount" ref="root" class="filter-summary">
    <p class="summary">
      <template v-if="hasCount">
        <span v-if="total !== null" class="tabular-nums">{{ recordsText(total) }}</span>
        <SkeletonBlock v-else width="6.5rem" height="0.75rem" rounded="full" label="Counting records" />
        <span aria-hidden="true">·</span>
      </template>
      <button
        ref="toggle"
        type="button"
        class="filters-toggle tabular-nums"
        :aria-expanded="isOpen"
        :aria-controls="LIST_ID"
        @click="isOpen = !isOpen"
      >
        {{ filtersText(activeCount) }}
      </button>
      <button type="button" class="clear-x" aria-label="Clear all filters" @click="clearAll">
        <UiIcon name="close" size="0.875rem" />
      </button>
    </p>

    <Transition name="list">
      <div v-if="isOpen" :id="LIST_ID" class="list overscroll-contain">
        <dl class="grid-rows">
          <div v-for="row in groupRows" :key="row.group.id" class="group-row">
            <dt class="group-name">{{ row.group.label }}</dt>
            <dd class="tokens">
              <span v-for="token in row.tokens" :key="token.id" class="token">
                <SkeletonBlock
                  v-if="token.isLoading"
                  width="4rem"
                  height="0.625rem"
                  rounded="full"
                  label="Loading taxon name"
                />
                <span v-else class="token-text" :class="{ 'sci-name': token.isScientific }" :title="token.text">{{
                  token.text
                }}</span>
                <button
                  type="button"
                  class="token-x"
                  :aria-label="`Remove ${row.group.label} filter ${token.text}`"
                  @click="removeToken(token, $event)"
                >
                  <UiIcon name="close" size="0.6875rem" />
                </button>
              </span>
            </dd>
          </div>
        </dl>
        <div class="list-foot">
          <span class="tabular-nums"
            >{{ filtersText(activeCount) }} in {{ groupRows.length }}
            {{ groupRows.length === 1 ? 'group' : 'groups' }}</span
          >
          <button type="button" class="clear-all" @click="clearAll">Clear all</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.filter-summary {
  position: relative;
}

/* A slim header pill: quiet, so the map and the search stay first. */
.summary {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  height: 2rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text-muted);
  font-size: 0.8125rem;
  white-space: nowrap;
}

/* The house text link, as a button: it opens the list rather than going anywhere. */
.filters-toggle {
  color: var(--text);
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
  transition: color var(--dur-fast) var(--ease);
}

.filters-toggle:hover,
.filters-toggle[aria-expanded='true'] {
  color: var(--accent);
}

/* Sits in the pill's right padding, so the pill keeps its size and the cross its 24 px target. */
.clear-x {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  margin-right: -0.5rem;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  transition:
    background var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.clear-x:hover {
  background: var(--surface-2);
  color: var(--text);
}

.list {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 25;
  width: 20rem;
  max-height: 60vh;
  overflow-y: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  font-size: 0.8125rem;
}

/* Dense on purpose: a line per group, its name in a fixed column so the values line up, hairlines edge to edge. */
.group-row {
  display: grid;
  grid-template-columns: 3.25rem minmax(0, 1fr);
  align-items: start;
  column-gap: 0.5rem;
  padding: 0.5rem 0.75rem;
}

.group-row + .group-row {
  border-top: 1px solid var(--border);
}

/* As tall as a token, so the name sits level with the first one. */
.group-name {
  color: var(--text-subtle);
  font-size: 0.75rem;
  line-height: 1.5rem;
}

.tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

/* A fill and no border: the rows' hairlines are the only lines in the list. */
.token {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  height: 1.5rem;
  padding-left: 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text);
  transition: background var(--dur-fast) var(--ease);
}

/* The whole token darkens as its cross is aimed at, so it's clear what goes. */
.token:has(.token-x:hover) {
  background: var(--surface-3);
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
  width: 1.375rem;
  height: 100%;
  color: var(--text-subtle);
  transition: color var(--dur-fast) var(--ease);
}

.token-x:hover {
  color: var(--text);
}

/* A quieter band, as the logo menu's brand column is. */
.list-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0.75rem;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-subtle);
  font-size: 0.75rem;
}

/* The house text link, as a button. */
.clear-all {
  color: var(--text);
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
  transition: color var(--dur-fast) var(--ease);
}

.clear-all:hover {
  color: var(--accent);
}

/* Phones: the pill is at the left, so its list opens rightwards, never wider than the screen. */
@media (max-width: 767.98px) {
  .list {
    right: auto;
    left: 0;
    max-width: calc(100vw - 2 * var(--header-gap));
  }
}

.list-enter-active,
.list-leave-active {
  transition:
    opacity var(--dur-fast) var(--ease),
    transform var(--dur-fast) var(--ease);
}

.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateY(-0.25rem);
}
</style>
