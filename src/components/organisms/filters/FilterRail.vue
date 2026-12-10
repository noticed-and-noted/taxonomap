<script setup lang="ts">
/**
 * Desktop filters: a slim rail of icons on the map's left edge, each named by
 * a tip on hover or keyboard focus. An active group shows its count on the icon's corner. Each icon opens its group in a flyout beside the rail, which stays open while
 * you use the map (and alongside the cell panel on the right). Escape, the
 * close button or the same icon hides it. Phones use the Filters sheet.
 * Settings (map colours) sits at the foot of the rail, apart from the filters.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BuildInfo from '~/components/atoms/BuildInfo.vue';
import LegalLinks from '~/components/atoms/LegalLinks.vue';
import HexOpacitySetting from '~/components/organisms/settings/HexOpacitySetting.vue';
import MapSettings from '~/components/organisms/settings/MapSettings.vue';
import OnboardingSettings from '~/components/organisms/settings/OnboardingSettings.vue';
import ReadingSettings from '~/components/organisms/settings/ReadingSettings.vue';
import SearchFitSetting from '~/components/organisms/settings/SearchFitSetting.vue';
import ThemePicker from '~/components/organisms/settings/ThemePicker.vue';
import {
  $activeFilterCount,
  $groupCounts,
  $visibleFilterGroups,
  SETTINGS,
  type FilterGroupId,
} from '~/lib/filter-groups';
import { clearFilterGroup, clearFilters } from '~/stores/filters';
import { $railOpen } from '~/stores/map-messages';
import { $tourOpen } from '~/stores/onboarding';
import FilterGroup from './FilterGroup.vue';

type PanelId = FilterGroupId | 'settings';

const counts = useStore($groupCounts);
const activeCount = useStore($activeFilterCount);
// Shared, so the legend can open a group and a resize can hand it to the phone sheet.
const open = useStore($railOpen);
// Analyse offers fewer groups than Explore and Near me.
const groups = useStore($visibleFilterGroups);
const current = computed(() =>
  open.value === 'settings' ? SETTINGS : (groups.value.find((group) => group.id === open.value) ?? null),
);
const buttons = ref<Record<string, HTMLButtonElement>>({});

/* The flyout may stop short of the dock below it, but never shorter than the rail beside it. */
const rail = ref<HTMLElement>();
const railHeight = ref(0);
let railObserver: ResizeObserver | undefined;
onMounted(() => {
  railObserver = new ResizeObserver(() => (railHeight.value = rail.value?.offsetHeight ?? 0));
  if (rail.value) railObserver.observe(rail.value);
});
onBeforeUnmount(() => railObserver?.disconnect());
const tourOpen = useStore($tourOpen);

// The tour (restarted from Settings) spotlights the rail itself, so the flyout makes way.
watch(tourOpen, (isOpen) => {
  if (isOpen) $railOpen.set(null);
});

function toggle(id: PanelId) {
  $railOpen.set(open.value === id ? null : id);
}

async function close() {
  const id = open.value;
  $railOpen.set(null);
  await nextTick();
  if (id) buttons.value[id]?.focus();
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation();
    void close();
  }
}

function label(name: string, count: number) {
  return count ? `${name}, ${count} active` : name;
}
</script>

<template>
  <div class="filter-rail-wrap" :style="{ '--rail-height': `${railHeight}px` }" @keydown="onKey">
    <nav ref="rail" class="rail" :class="{ 'has-flyout': current }" aria-label="Filters" data-tour="filters">
      <div v-for="group in groups" :key="group.id" class="rail-item">
        <button
          :ref="(element) => element && (buttons[group.id] = element as HTMLButtonElement)"
          :data-tour="`rail-${group.id}`"
          type="button"
          class="rail-btn"
          :class="{ active: counts[group.id] }"
          :aria-expanded="open === group.id"
          aria-controls="filter-flyout"
          :aria-label="label(group.title, counts[group.id])"
          @click="toggle(group.id)"
        >
          <svg
            viewBox="0 0 24 24"
            class="size-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path :d="group.icon" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="rail-tip" aria-hidden="true">{{ group.label }}</span>
        </button>
        <span v-if="counts[group.id]" class="badge tabular-nums" aria-hidden="true">{{ counts[group.id] }}</span>
      </div>
      <button
        v-if="activeCount"
        type="button"
        class="rail-btn rail-clear"
        aria-label="Clear all filters"
        @click="clearFilters"
      >
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
        <span class="rail-tip" aria-hidden="true">Clear all filters</span>
      </button>
      <button
        :ref="(element) => element && (buttons.settings = element as HTMLButtonElement)"
        type="button"
        class="rail-btn rail-settings"
        data-tour="rail-settings"
        :aria-label="SETTINGS.label"
        :aria-expanded="open === 'settings'"
        aria-controls="filter-flyout"
        @click="toggle('settings')"
      >
        <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path :d="SETTINGS.icon" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="rail-tip" aria-hidden="true">{{ SETTINGS.label }}</span>
      </button>
    </nav>

    <div class="flyout-slot">
      <Transition name="flyout">
        <section
          v-if="current"
          id="filter-flyout"
          class="flyout"
          :class="{ filters: current.id !== 'settings' }"
          :aria-labelledby="'filter-flyout-title'"
        >
          <header class="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <h2 id="filter-flyout-title" class="font-display text-lg">{{ current.title }}</h2>
            <button
              v-if="current.id !== 'settings' && counts[current.id]"
              type="button"
              class="clear-group ml-auto"
              :aria-label="`Clear all ${current.title} filters`"
              @click="clearFilterGroup(current.id)"
            >
              Clear all
            </button>
            <button
              type="button"
              class="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
              :aria-label="current.id === 'settings' ? 'Hide settings' : `Hide ${current.title} filters`"
              @click="close"
            >
              <svg
                viewBox="0 0 24 24"
                class="size-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div v-if="current.id === 'settings'" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3">
            <!-- The map page's header has no theme toggle; the other pages keep theirs. -->
            <section class="-mx-4 border-b border-border px-4 pb-3 mb-3" aria-labelledby="theme-setting-title">
              <h3 id="theme-setting-title" class="mb-2 font-sans text-sm font-medium">Theme</h3>
              <ThemePicker />
            </section>
            <MapSettings />
            <HexOpacitySetting class="-mx-4 border-t border-border px-4 py-3" />
            <section class="-mx-4 border-t border-border px-4 py-3" aria-labelledby="reading-settings-title">
              <h3 id="reading-settings-title" class="mb-2 font-sans text-sm font-medium">Reading and display</h3>
              <ReadingSettings in-settings />
            </section>
            <SearchFitSetting class="-mx-4 border-t border-border px-4 py-3" />
            <OnboardingSettings class="-mx-4 border-t border-border px-4 py-3" />
            <LegalLinks class="-mx-4 border-t border-border px-4 py-2" />
            <BuildInfo class="pb-3" />
          </div>
          <div v-else class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5">
            <FilterGroup :group="current.id" />
          </div>
        </section>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
/*
 * Full height of the rail region, so the flyout's max-height resolves and a
 * long panel (settings) scrolls inside it. The empty space lets clicks
 * through to the map.
 */
.filter-rail-wrap {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 100%;
  pointer-events: none;
}
.rail,
.flyout {
  pointer-events: auto;
}

.rail {
  display: flex;
  flex-direction: column;
  /* The region starts below the header; a margin of the header's height centres the rail on the whole window. */
  margin-bottom: var(--header-offset);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.rail-btn {
  position: relative;
  display: grid;
  place-items: center;
  /* Edge to edge, so a hover or open fill meets the rail's border with no gap. */
  width: 3rem;
  height: 2.75rem;
  color: var(--text-muted);
  transition:
    color var(--dur-fast) var(--ease),
    background var(--dur-fast) var(--ease);
}
/* The end buttons take the rail's inner corners, so their fill follows its outline. */
.rail > :first-child,
.rail > :first-child .rail-btn {
  border-top-left-radius: calc(var(--radius-lg) - 1px);
  border-top-right-radius: calc(var(--radius-lg) - 1px);
}
.rail > :last-child,
.rail > :last-child .rail-btn {
  border-bottom-left-radius: calc(var(--radius-lg) - 1px);
  border-bottom-right-radius: calc(var(--radius-lg) - 1px);
}
.rail-btn:hover {
  color: var(--text);
  background: var(--surface-2);
}
.rail-btn.active {
  color: var(--text);
}
.rail-btn[aria-expanded='true'] {
  color: var(--text);
  background: var(--accent-soft);
}

/* The name, beside the button on hover or keyboard focus; never over an open flyout. */
.rail-tip {
  position: absolute;
  left: calc(100% + 0.625rem);
  top: 50%;
  z-index: 1;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text);
  font-size: 0.75rem;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  translate: -0.25rem -50%;
  transition:
    opacity var(--dur-fast) var(--ease),
    translate var(--dur-fast) var(--ease);
}

.rail:not(.has-flyout) .rail-btn:is(:hover, :focus-visible) .rail-tip {
  opacity: 1;
  translate: 0 -50%;
}

.rail-item {
  position: relative;
}

/* Over the icon's corner; clicks pass through to the button, which names the count for screen readers. */
.badge {
  position: absolute;
  top: 0.1875rem;
  right: 0.1875rem;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1;
  pointer-events: none;
}

/* A hairline across the rail sets these apart from the filters. */
.rail-settings::before,
.rail-clear::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0.5rem;
  right: 0.5rem;
  border-top: 1px solid var(--border);
}

/* Alone on the rail (Spread takes no filters), there is nothing to divide it from. */
.rail-settings:first-child::before {
  content: none;
}

/* The house text link, as a button: clears the open group, beside its close button. */
.clear-group {
  color: var(--text);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
  transition: color var(--dur-fast) var(--ease);
}

.clear-group:hover {
  color: var(--accent);
}

/* The filter groups' tiles and eight-step scale need more room than settings. */
.flyout.filters {
  width: 23.75rem;
  max-width: var(--flyout-max, 23.75rem);
}
/*
 * Centres the flyout on the rail, between two spacers sharing the free space. The lower one starts a header's
 * height taller, as the rail's margin does, so both centre on the whole window. It never drops below the dock's
 * clearance, so a flyout too tall to centre slides up just enough to stay clear of the legend dock.
 */
.flyout-slot {
  display: flex;
  flex-direction: column;
  height: 100%;
  pointer-events: none;
}
.flyout-slot::before,
.flyout-slot::after {
  content: '';
  flex: 1 1 0;
}
.flyout-slot::after {
  flex-basis: var(--header-offset);
  min-height: var(--dock-clear, 0px);
}
.flyout {
  /* Short of room, the spacers give way first, so a tall flyout keeps all the height its max-height allows. */
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  width: 18rem;
  max-width: var(--flyout-max, 18rem);
  /* --dock-clear: the legend dock's height plus a gap, set by ExplorerOverlay. */
  max-height: max(var(--rail-height, 0px), 100% - var(--dock-clear, 0px));
  overflow: hidden;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.flyout-enter-active,
.flyout-leave-active {
  transition:
    transform var(--dur-slow) var(--ease),
    opacity var(--dur-slow) var(--ease);
}
.flyout-enter-from,
.flyout-leave-to {
  transform: translateX(-12px);
  opacity: 0;
}
</style>
