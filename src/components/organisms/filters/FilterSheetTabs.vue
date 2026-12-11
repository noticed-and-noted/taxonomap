<script setup lang="ts">
/**
 * The phone Filters sheet's tabs: a word for each filter group the mode offers, as on the desktop rail, with the
 * map settings as an icon at the far end.
 */
import { useStore } from '@nanostores/vue';
import { nextTick } from 'vue';
import { $groupCounts, $visibleFilterGroups, SETTINGS, type FilterGroupId } from '~/lib/filter-groups';

const tab = defineModel<FilterGroupId | 'settings'>({ required: true });

const groupCounts = useStore($groupCounts);
const groups = useStore($visibleFilterGroups);

const TRANSITION_CLASS = 'sheet-tab-transition';
let latestTransition: ViewTransition | undefined;

/** Picks a tab, sliding the underline across to it where the browser can (reduced motion stills it, in global.css). */
async function select(id: FilterGroupId | 'settings') {
  if (tab.value === id) return;
  if (!document.startViewTransition) {
    tab.value = id;
    return;
  }
  document.documentElement.classList.add(TRANSITION_CLASS);
  const transition = document.startViewTransition(async () => {
    tab.value = id;
    await nextTick();
  });
  latestTransition = transition;
  try {
    await transition.finished;
  } finally {
    // A quicker second pick skips this transition while its own still needs the class.
    if (latestTransition === transition) document.documentElement.classList.remove(TRANSITION_CLASS);
  }
}

/** The group's name, with how many of its filters are on, for screen readers. */
function tabName(name: string, count: number) {
  return count ? `${name}, ${count} active` : name;
}
</script>

<template>
  <div role="tablist" aria-label="Filter groups" class="flex border-b border-border">
    <button
      v-for="group in groups"
      :key="group.id"
      role="tab"
      type="button"
      class="sheet-tab"
      :aria-selected="tab === group.id"
      :aria-label="tabName(group.label, groupCounts[group.id])"
      @click="select(group.id)"
    >
      {{ group.label }}
      <span v-if="groupCounts[group.id]" class="active-dot" aria-hidden="true" />
      <span v-if="tab === group.id" class="underline" aria-hidden="true" />
    </button>
    <button
      role="tab"
      type="button"
      class="sheet-tab settings-tab"
      :aria-selected="tab === 'settings'"
      aria-label="Map settings"
      @click="select('settings')"
    >
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <path :d="SETTINGS.icon" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span v-if="tab === 'settings'" class="underline" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
/* Padded out to a 44 px target; the underline runs a little past the word at each end. */
.sheet-tab {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 0.625rem;
  color: var(--text-muted);
  font-size: 0.875rem;
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease);
}

.sheet-tab:first-child {
  padding-left: 0.25rem;
}

.sheet-tab[aria-selected='true'] {
  color: var(--text);
}

/* Touch screens keep :hover after a tap, which would leave the last tab lit. */
@media (hover: hover) {
  .sheet-tab:hover {
    color: var(--text);
  }
}

/* An element, not ::after, as view transitions capture elements: the name slides it to the picked tab. */
.underline {
  position: absolute;
  bottom: -1px;
  left: 0.375rem;
  right: 0.375rem;
  height: 2px;
  border-radius: 1px;
  background: var(--accent);
  view-transition-name: sheet-tab-underline;
}

.sheet-tab:first-child .underline {
  left: 0;
}

.settings-tab {
  justify-content: center;
  min-width: 2.75rem;
  margin-left: auto;
  padding: 0;
}

.settings-tab .underline {
  left: 0.5rem;
  right: 0.5rem;
}

/* An active group gets a dot at the word's top right, in the tab's padding; the count is in its name. */
.active-dot {
  position: absolute;
  top: 0.75rem;
  right: 0.0625rem;
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 50%;
  background: var(--accent);
}
</style>

<style>
::view-transition-group(sheet-tab-underline) {
  animation-duration: var(--dur);
  animation-timing-function: var(--ease);
}

/* Only the underline moves: the rest of the page swaps at once rather than cross-fading. */
html.sheet-tab-transition::view-transition-old(root),
html.sheet-tab-transition::view-transition-new(root) {
  animation: none;
}
</style>
