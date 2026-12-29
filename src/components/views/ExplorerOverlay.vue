<script setup lang="ts">
/**
 * Map-page controls (client:only): filter rail, basemap switcher, legend, and
 * the results, About and filters panels (side panel / bottom sheet). On small screens
 * the filters move into the sheet behind a Filters button, with a count on it.
 * The mode switch picks Explore (these controls), Dots (`?dots=1`: its group and settings alone, and DotsPanels for a
 * picked dot), Near me (`?near=1`, the NearExplorer panel) or Analyse (`?analyse=1`, the AnalysePanel).
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import BasemapMenu from '~/components/organisms/settings/BasemapMenu.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ShareButton from '~/components/molecules/ShareButton.vue';
import FilterGroup from '~/components/organisms/filters/FilterGroup.vue';
import FilterRail from '~/components/organisms/filters/FilterRail.vue';
import FilterCard from '~/components/organisms/filters/FilterCard.vue';
import FilterSummary from '~/components/organisms/filters/FilterSummary.vue';
import FilterSheetSettings from '~/components/organisms/filters/FilterSheetSettings.vue';
import FilterSheetTabs from '~/components/organisms/filters/FilterSheetTabs.vue';
import MapLegend from '~/components/organisms/map/MapLegend.vue';
import SpreadLegend from '~/components/organisms/map/SpreadLegend.vue';
import DotsLegend from '~/components/organisms/map/DotsLegend.vue';
import MapProgress from '~/components/organisms/map/MapProgress.vue';
import ModeSwitcher from '~/components/organisms/site/ModeSwitcher.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { useLazyPanels } from '~/composables/useLazyPanels';
import { LANDSCAPE_PHONE_QUERY, NO_RAIL_QUERY, SHEET_QUERY } from '~/lib/breakpoints';
import { $activeFilterCount, type FilterGroupId } from '~/lib/filter-groups';
import { roundedArea, compact, coordinates } from '~/lib/format';
import { occurrenceCount } from '~/lib/gbif';
import { MODE_OPTIONS } from '~/lib/map-modes';
import { LOCATE_LABEL, readLocation } from '~/lib/map/locateControl';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import {
  $aboutFlights,
  $isAboutBehind,
  $openAboutKey,
  $tuckedAboutKey,
  closeAbout,
  forgetAbout,
  openAboutFromLink,
  returnToAbout,
  settleAboutLink,
} from '~/stores/about';
import { clearHexSelection, $panel, $selectedHex, $taxonKey, type Panel } from '~/stores/explorer';
import { $occurrenceFilter, clearFilters } from '~/stores/filters';
import { $dotGroup, $dotsDrawMap, $dotsState } from '~/stores/dots';
import { $spreadHeatShowing, $spreadMap } from '~/stores/spread';
import { $hexGeometry, $mapUnsupported, $railOpen, $viewCheck } from '~/stores/map-messages';
import { $analysePanelOpen, $mode, ANALYSE_FILTER_GROUPS, settleModeLink } from '~/stores/mode';
import { $nearAt, $nearCountFailed, $nearMode, $nearPanelOpen, $nearTotal } from '~/stores/near';
import { $analyseTourSeen, $tourSeen } from '~/stores/onboarding';
import { $locateFailure, flyToLocation } from '~/stores/fly-to-location';
import { $shareOpen } from '~/stores/share';
import { $taxa } from '~/stores/taxon';

/** What only shows once asked for: left out of the first download, then fetched as soon as the map has drawn. */
const { AboutPanel, AnalysePanel, AnalyseTour, DotsPanels, HexPanel, NearExplorer, OnboardingTour, ShareCard } =
  useLazyPanels({
    AboutPanel: () => import('~/components/organisms/about/AboutPanel.vue'),
    AnalysePanel: () => import('~/components/organisms/analyse/AnalysePanel.vue'),
    AnalyseTour: () => import('~/components/organisms/onboarding/AnalyseTour.vue'),
    DotsPanels: () => import('~/components/organisms/dots/DotsPanels.vue'),
    HexPanel: () => import('~/components/organisms/cell/HexPanel.vue'),
    NearExplorer: () => import('~/components/organisms/near/NearExplorer.vue'),
    OnboardingTour: () => import('~/components/organisms/onboarding/OnboardingTour.vue'),
    ShareCard: () => import('~/components/organisms/share/ShareCard.vue'),
  });

const panel = useStore($panel);
const tourSeen = useStore($tourSeen);
const analyseTourSeen = useStore($analyseTourSeen);
const shareOpen = useStore($shareOpen);
const hex = useStore($selectedHex);
const activeFilters = useStore($activeFilterCount);
/** Phone Filters sheet: one tab per group (as the desktop rail), plus map settings. */
const filterTab = ref<FilterGroupId | 'settings'>('what');
const near = useStore($nearMode);
const mapUnsupported = useStore($mapUnsupported);

/** Whether panels are bottom sheets (phones). */
const hasSheets = ref(window.matchMedia(SHEET_QUERY).matches);

/** Slide the dock off to the left to see the map behind it; phones start with it away, for the map's room. */
const dockStashed = ref(hasSheets.value || window.matchMedia(LANDSCAPE_PHONE_QUERY).matches);

/** The rail's flyout stops above the dock, whose height follows its content (the legend's notice). */
const dock = ref<HTMLElement>();
const dockHeight = ref(0);
const dockClear = computed(() => (dockHidden.value ? '0px' : `calc(${dockHeight.value}px + 0.5rem)`));
let dockObserver: ResizeObserver | undefined;
// An empty map's notice lives in the legend: bring it back if it was slid away, and slide it away again once records return.
const viewCheck = useStore($viewCheck);
const restashOnRecords = ref(false);
watch(
  () => viewCheck.value.isEmpty,
  (isEmpty) => {
    if (isEmpty) {
      restashOnRecords.value = dockStashed.value;
      dockStashed.value = false;
      return;
    }
    if (restashOnRecords.value) dockStashed.value = true;
    restashOnRecords.value = false;
  },
);

const mode = useStore($mode);
const isExplore = computed(() => mode.value === 'explore');
const isAnalyse = computed(() => mode.value === 'analyse');
const isDots = useStore($dotsDrawMap);

const allResultsOpen = computed(() => panel.value === 'results');
const resultsOpen = computed(
  () => isExplore.value && (allResultsOpen.value || (panel.value === 'hex' && hex.value !== null)),
);
const filtersOpen = computed(() => panel.value === 'filters');
const filterSheetTitle = computed(() => {
  if (filterTab.value === 'settings') return isDots.value ? 'Settings' : 'Map settings';
  return isDots.value ? 'Group' : 'Filters';
});
const openAboutKey = useStore($openAboutKey);
const tuckedAboutKey = useStore($tuckedAboutKey);
/** The taxon the panel is About, open or tucked aside; null while the panel is the results. */
const aboutKey = computed(() => (isExplore.value ? (openAboutKey.value ?? tuckedAboutKey.value) : null));
const aboutOpen = computed(() => isExplore.value && openAboutKey.value !== null);
const isAboutBehind = useStore($isAboutBehind);
const aboutFlights = useStore($aboutFlights);
const panelOpen = computed(() => resultsOpen.value || aboutOpen.value || filtersOpen.value);

const taxa = useStore($taxa);
const aboutTaxon = computed(() => taxa.value.find((taxon) => taxon.key === aboutKey.value && !taxon.loading));
const aboutName = computed(() => aboutTaxon.value?.commonName ?? aboutTaxon.value?.scientificName ?? 'About');

const panelTitle = computed(() => {
  // A sheet has no room for the name under its title, so the name is the title.
  if (aboutKey.value !== null) return hasSheets.value ? aboutName.value : 'About';
  return hex.value ? 'Hex' : 'All records';
});
const hexGeometry = useStore($hexGeometry);

/** Where the hex was picked and roughly how big it is: "52.50° N, 1.50° W", "1,200 km²". */
const hexSubtitle = computed(() => {
  if (!hex.value || !hexGeometry.value) return undefined;
  const [lng, lat] = hex.value;
  return [coordinates(lng, lat), roundedArea(ringAreaKm2(hexGeometry.value.ring))];
});

/** Beside About, the taxon's class and family, each a way into the tree; a sheet has its scientific name and family. */
const panelSubtitle = computed(() => {
  if (aboutKey.value === null) return hexSubtitle.value;
  const scientificName = aboutTaxon.value?.commonName && aboutTaxon.value.scientificName;
  // The side panel's own heading has it.
  return hasSheets.value && scientificName ? [{ label: scientificName, isScientific: true }] : [];
});

/** The panel's back button: from About to where it was opened, and from its records back to it. */
function goBack() {
  if (aboutOpen.value) closeAbout();
  else returnToAbout();
}

/** Shows the panel again: About if it was tucked away, else the selected cell's results, or all of them with none selected. */
function showResults() {
  if (aboutKey.value !== null) $panel.set('about');
  else $panel.set(hex.value ? 'hex' : 'results');
}

/** Tucks the results panel away, keeping the selected cell. */
function hideResults() {
  $panel.set('none');
}

/** Closes the results panel and drops the selected cell, so it opens on all results next time. */
function closeResults() {
  // Sliding a sheet down only puts About away: the bottom bar still names it.
  if (aboutOpen.value && !hasSheets.value) forgetAbout();
  clearHexSelection();
  $panel.set('none');
}

/** The phone Explore button: lists everything the filters match (dropping the selected cell), or About while that is on; or hides it. */
function toggleAllResults() {
  if (allResultsOpen.value || aboutOpen.value) {
    $panel.set('none');
    return;
  }
  if (aboutKey.value !== null) return returnToAbout();
  clearHexSelection();
  $panel.set('results');
}

const nearPanelOpen = useStore($nearPanelOpen);
const nearTotal = useStore($nearTotal);

const analysePanelOpen = useStore($analysePanelOpen);
const filter = useStore($occurrenceFilter);
const spreadMap = useStore($spreadMap);
const isSpreadHeat = useStore($spreadHeatShowing);
const currentMode = computed(() => MODE_OPTIONS.find((option) => option.value === mode.value)!);

/** Records matching the filters, for the phone's Explore button and the summary under the search; Explore only. */
const exploreTotal = ref<number | null>(null);
const { run: runExploreTotal, cancel: cancelExploreTotal, error: exploreError } = useLatestLoad();
watch(
  // By content: the store hands out an equal filter afresh as the page settles, which would cancel the count and ask again.
  [() => JSON.stringify(filter.value), isExplore],
  ([, isExploring]) => {
    exploreTotal.value = null;
    if (!isExploring) return cancelExploreTotal();
    void runExploreTotal(async (signal) => {
      const total = await occurrenceCount(filter.value, signal);
      if (!signal.aborted) exploreTotal.value = total;
    });
  },
  { immediate: true },
);

const dotGroup = useStore($dotGroup);
const dotsState = useStore($dotsState);
/** What the phone's bottom bar names: the taxon About is on, the group of dots, else the mode. */
const barLabel = computed(() => {
  if (aboutKey.value !== null) return aboutName.value;
  return (isDots.value && dotGroup.value?.label) || currentMode.value.label;
});

/** The mode's record count, on the phone's mode button and under the search; Analyse has none yet. */
const modeTotal = computed(() => {
  if (isExplore.value) return exploreTotal.value;
  if (isDots.value) return dotsState.value.totals?.records ?? null;
  return near.value ? nearTotal.value : null;
});
const nearAt = useStore($nearAt);
const hasNearCountFailed = useStore($nearCountFailed);
/** Whether the mode has a record count to show or on its way: Explore, and Near me once an area is picked. */
const hasRecordCount = computed(() => {
  if (isExplore.value) return exploreError.value === null;
  if (isDots.value) return dotsState.value.status !== 'failed';
  return near.value && nearAt.value !== null && !hasNearCountFailed.value;
});
const modeListOpen = computed(() => {
  if (isExplore.value) return allResultsOpen.value || aboutOpen.value;
  if (isDots.value) return filtersOpen.value && filterTab.value === 'what';
  return near.value ? nearPanelOpen.value : analysePanelOpen.value;
});

/** The bottom bar's last button: the filters, or in Dots its settings. */
const filtersLabel = computed(() => {
  if (isDots.value) return 'Settings';
  return activeFilters.value ? `Filters, ${activeFilters.value} active` : 'Filters';
});

const isLocating = ref(false);

/** The bottom bar's Go to my location: reads the location once and flies the map there. */
function locate() {
  if (isLocating.value) return;
  isLocating.value = true;
  readLocation(flyToLocation, (failure) => {
    isLocating.value = false;
    $locateFailure.set(failure);
  });
}

/** Dots' two phone buttons: each opens the sheet on its own tab, or closes it from there. */
function toggleDotsSheet(tab: 'what' | 'settings') {
  if (filtersOpen.value && filterTab.value === tab) return closeFilters();
  filterTab.value = tab;
  if (!filtersOpen.value) showFilters();
}

/** The phone's mode button: toggles Explore's all results, Dots' groups, or Near me's or Analyse's panel. */
function toggleModeList() {
  if (isExplore.value) return toggleAllResults();
  if (isDots.value) return toggleDotsSheet('what');
  if (near.value) return $nearPanelOpen.set(!nearPanelOpen.value);
  $analysePanelOpen.set(!analysePanelOpen.value);
}
/** An open sheet slides the dock away; closing it brings the dock back as the viewer left it. */
const sheetCoversDock = ref(false);
watch(
  () =>
    hasSheets.value &&
    (panelOpen.value || (isAnalyse.value && analysePanelOpen.value) || (near.value && nearPanelOpen.value)),
  (covers) => (sheetCoversDock.value = covers),
);
const dockHidden = computed(() => dockStashed.value || sheetCoversDock.value);

/** Slides the dock away or back, as the viewer asks. */
function toggleDock() {
  dockStashed.value = !dockHidden.value;
  sheetCoversDock.value = false;
  // The viewer chose for themself: don't undo it when records return.
  restashOnRecords.value = false;
}
const onSheetQuery = (event: MediaQueryListEvent) => (hasSheets.value = event.matches);

/** The panel the Filters sheet opened over, to go back to. */
let panelUnderFilters: Panel = 'none';

/** Opens the Filters sheet over whatever panel is showing. */
function showFilters() {
  panelUnderFilters = $panel.get();
  $panel.set('filters');
}

/** The phone Filters button: opens the sheet, or closes it back to what it opened over. */
function openFilters() {
  if (filtersOpen.value) return closeFilters();
  // Analyse offers only some groups; open on one it has.
  const isTabOffered =
    filterTab.value === 'settings' || !isAnalyse.value || ANALYSE_FILTER_GROUPS.includes(filterTab.value);
  if (!isTabOffered) filterTab.value = 'where';
  showFilters();
}

/**
 * Closes the filters, back to About (while its taxon is still set) or all records if they opened over it, or the cell
 * panel if one is selected.
 */
function closeFilters() {
  if (panelUnderFilters === 'about' && $taxonKey.get() !== null) return $panel.set('about');
  if (panelUnderFilters === 'results') return $panel.set('results');
  $panel.set(hex.value ? 'hex' : 'none');
}

/** Crossing the phone width with filters open: move them between the rail's flyout and the sheet, on the same group. */
function swapFilterLayout(event: MediaQueryListEvent) {
  if (event.matches) {
    const group = $railOpen.get();
    if (!group) return;
    $railOpen.set(null);
    filterTab.value = group;
    showFilters();
  } else if (filtersOpen.value) {
    $railOpen.set(filterTab.value);
    closeFilters();
  }
}

let phoneQuery: MediaQueryList | undefined;
let sheetQuery: MediaQueryList | undefined;
onMounted(() => {
  settleAboutLink();
  settleModeLink();
  document.addEventListener('click', openAboutFromLink, true);
  phoneQuery = window.matchMedia(NO_RAIL_QUERY);
  phoneQuery.addEventListener('change', swapFilterLayout);
  sheetQuery = window.matchMedia(SHEET_QUERY);
  sheetQuery.addEventListener('change', onSheetQuery);
  dockObserver = new ResizeObserver(() => (dockHeight.value = dock.value?.offsetHeight ?? 0));
  if (dock.value) dockObserver.observe(dock.value);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', openAboutFromLink, true);
  phoneQuery?.removeEventListener('change', swapFilterLayout);
  sheetQuery?.removeEventListener('change', onSheetQuery);
  dockObserver?.disconnect();
});
</script>

<template>
  <div
    class="explorer-overlay pointer-events-none absolute inset-0 z-10"
    :class="{ 'panel-open': panelOpen && isExplore, near, analyse: isAnalyse }"
  >
    <NearExplorer v-if="near" />
    <AnalysePanel v-if="isAnalyse" />
    <OnboardingTour v-if="!tourSeen && isExplore && !mapUnsupported" />
    <AnalyseTour v-if="!analyseTourSeen && isAnalyse && !mapUnsupported" />
    <ShareCard v-if="shareOpen && !mapUnsupported" />
    <div
      class="top-bar pointer-events-none absolute left-3 right-3 top-3 flex items-start justify-between gap-2 *:pointer-events-auto"
    >
      <!-- Below the row, centred on the page. -->
      <MapProgress v-if="!near" class="bar-status absolute left-1/2 -translate-x-1/2" />
      <!-- The header's right end, level with the search: the basemap from 640px (phones have it in the sheet),
           and the modes at every width. -->
      <Teleport defer to="#header-map">
        <!-- The dots have one map of their own under them. -->
        <div v-if="!isDots" class="hidden h-full sm:block"><BasemapMenu /></div>
      </Teleport>
      <Teleport defer to="#header-mode">
        <div class="h-full"><ModeSwitcher /></div>
      </Teleport>
      <!-- The records and filters, under the search; phones show only the filters, as the bottom bar has the count. -->
      <Teleport defer to="#header-below-search">
        <template v-if="!isAnalyse && !isDots">
          <div class="hidden md:block">
            <FilterSummary :total="modeTotal" :has-count="hasRecordCount" />
          </div>
          <div class="md:hidden"><FilterCard @edit="openFilters" /></div>
        </template>
      </Teleport>
    </div>

    <!-- Phones: a slim bar along the bottom, within a thumb's reach. Its left side opens the mode's own list
         (Explore's results, Near me's list or Analyse's panel) under its record count; its right side opens Filters,
         marked by a dot while any are on. -->
    <div class="phone-bottom-row pointer-events-auto absolute flex rail:hidden">
      <button type="button" class="list-btn" :aria-expanded="modeListOpen" @click="toggleModeList">
        <svg
          viewBox="0 0 24 24"
          class="size-4 text-subtle"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 15 6-6 6 6" />
        </svg>
        <!-- Analyse has no count yet, so the mode's name stands alone; a count on its way shows as a placeholder. -->
        <span class="flex min-w-0 items-center gap-1.5 tabular-nums">
          <!-- A long name gives way, never the count. -->
          <span class="truncate">{{ barLabel }}</span>
          <span v-if="modeTotal !== null" class="shrink-0 text-muted">· {{ compact(modeTotal) }} records</span>
          <template v-else-if="hasRecordCount">
            <span class="text-muted" aria-hidden="true">·</span>
            <SkeletonBlock width="8.5rem" height="0.75rem" rounded="full" label="Counting records" />
          </template>
        </span>
      </button>
      <button
        type="button"
        class="locate-btn"
        :aria-label="LOCATE_LABEL"
        :title="LOCATE_LABEL"
        :aria-busy="isLocating"
        @click="locate"
      >
        <svg
          viewBox="0 0 24 24"
          class="size-[1.375rem]"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 11.5 20 4l-7.5 16-1.8-6.7z" />
        </svg>
      </button>
      <button
        type="button"
        class="filters-btn"
        data-tour="filters"
        :aria-label="filtersLabel"
        :aria-expanded="isDots ? filtersOpen && filterTab === 'settings' : filtersOpen"
        @click="isDots ? toggleDotsSheet('settings') : openFilters()"
      >
        <UiIcon v-if="isDots" name="sliders" class="size-[1.375rem]" />
        <svg
          v-else
          viewBox="0 0 24 24"
          class="size-[1.375rem]"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
        <span v-if="activeFilters" class="active-dot" aria-hidden="true"></span>
      </button>
    </div>

    <!-- Phones: Analyse's timeline tray (AnalyseDialTray) sits here, on top of the bottom row. -->
    <div class="phone-tray pointer-events-auto absolute inset-x-0 rail:hidden"></div>

    <!-- Stays in Near me too, on wider screens; on phones an open sheet slides it away (sheetCoversDock). -->
    <div
      ref="dock"
      class="bottom-dock pointer-events-auto absolute bottom-3 left-(--edge-left) rounded-lg p-3"
      :class="{ stashed: dockHidden, covered: sheetCoversDock }"
    >
      <!-- Same edge tab as SidePanel's: tucked under the dock so its shadow falls across the join. -->
      <button
        type="button"
        class="stash-toggle absolute -z-10 left-full [clip-path:inset(-30px_-30px_-30px_0)] top-1/2 grid h-10 w-6 -translate-y-1/2 place-items-center rounded-r-md border border-l-0 border-border bg-surface text-muted shadow-panel hover:text-text"
        :aria-label="dockHidden ? 'Show legend' : 'Slide legend away'"
        :aria-expanded="!dockHidden"
        @click="toggleDock"
      >
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path :d="dockHidden ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'" />
        </svg>
      </button>
      <DotsLegend v-if="isDots" class="w-full max-w-60" data-tour="legend" />
      <!-- Spread by first record colours cells new or existing, not by density. -->
      <MapLegend v-else-if="!spreadMap || isSpreadHeat" class="w-full max-w-60" data-tour="legend" />
      <SpreadLegend v-else class="w-full max-w-60" />
    </div>

    <div
      class="rail-region pointer-events-none absolute bottom-3 left-(--edge-left) top-3 hidden *:pointer-events-auto rail:block"
      :style="{ '--dock-clear': dockClear }"
    >
      <FilterRail :total="modeTotal" />
    </div>

    <div class="pointer-events-auto">
      <DotsPanels v-if="isDots" :has-sheets="hasSheets" />
      <!-- Only fills while open, so a tucked panel makes no requests. -->
      <ResponsivePanel
        v-if="isExplore"
        :title="panelTitle"
        :subtitle="panelSubtitle"
        :open="resultsOpen || aboutOpen"
        :map-glance="aboutFlights"
        collapsible
        flush
        :tab-label="aboutKey === null ? 'Explore' : 'About'"
        @close="closeResults"
        @collapse="hideResults"
        @open="showResults"
      >
        <template v-if="aboutKey !== null || isAboutBehind" #leading>
          <QuietIconButton icon="chevron-left" :label="aboutKey === null ? 'Back to About' : 'Back'" @click="goBack" />
        </template>
        <template #actions>
          <ShareButton />
          <!-- Phones have no side panel to tuck aside, so this is desktop only (md: the side panel's breakpoint). -->
          <button
            type="button"
            class="ml-auto hidden size-8 place-items-center rounded-md text-subtle hover:bg-surface-3 hover:text-text md:grid"
            aria-label="Tuck panel aside"
            @click="hideResults"
          >
            <svg
              viewBox="0 0 24 24"
              class="size-4"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <path d="M15 4v16M10 10l2 2-2 2" />
            </svg>
          </button>
        </template>
        <AboutPanel
          v-if="aboutOpen"
          :key="aboutKey!"
          :taxon-key="aboutKey!"
          :matching-total="exploreError ? undefined : exploreTotal"
        />
        <HexPanel v-else-if="resultsOpen" />
      </ResponsivePanel>
      <ResponsivePanel :title="filterSheetTitle" :open="filtersOpen" @close="closeFilters">
        <template v-if="filtersOpen" #top>
          <FilterSheetTabs v-model="filterTab" />
        </template>
        <!-- A dot's own panel can share too, but with none picked this is a phone's only way to it. -->
        <template v-if="filtersOpen && isDots && !mapUnsupported" #actions>
          <ShareButton />
        </template>
        <template v-else-if="filtersOpen && activeFilters" #actions>
          <button type="button" class="clear-all" aria-label="Clear all filters" @click="clearFilters">
            Clear all
          </button>
        </template>
        <!-- The groups cancel the sheet's top padding: What, When and How open on a band flush under the tabs. -->
        <div :class="filterTab === 'settings' ? 'pt-1' : '-mt-3'">
          <FilterSheetSettings v-if="filterTab === 'settings'" role="tabpanel" />
          <div v-else :id="`filters-panel-${filterTab}`" role="tabpanel" :aria-labelledby="`filters-tab-${filterTab}`">
            <FilterGroup :group="filterTab" is-compact />
          </div>
        </div>
      </ResponsivePanel>
    </div>
  </div>
</template>

<style scoped>
/* The map's notes sit the filter summary's 6px under the header, or 6px under the summary itself while it shows.
   They are placed in the top bar, which starts 0.75rem below the header. */
.bar-status {
  top: calc(0.375rem - 0.75rem);
  transition: top var(--dur) var(--ease);
}
:global(.app-shell:has(.filter-summary) .bar-status) {
  top: 2rem;
}

/* Phones: under the filter card, whose height FilterCard publishes, as it changes while it opens. */
@media (max-width: 767.98px) {
  :global(.app-shell:has(.filter-card) .bar-status) {
    top: var(--filter-card-height, 2.625rem);
  }
}

/* Phones: a 48px pill floating over the map, clear of the home indicator, with no boxes inside it. */
.phone-bottom-row {
  left: var(--header-gap);
  right: var(--header-gap);
  bottom: var(--phone-bar-lift);
  align-items: stretch;
  height: 3rem;
  border: 1px solid var(--border);
  /* A pill: half its height, so the corners run round its ends. */
  border-radius: 1.5rem;
  background: var(--surface);
  color: var(--text);
  font-size: 0.875rem;
  /* Above the sheets (z-20), so one slides up from behind the bar and stays above it. */
  z-index: 21;
  transition-property: left, right, bottom, height, padding, border-radius, background-color;
  transition-duration: var(--dur);
  transition-timing-function: var(--ease);
}
/* While a sheet is open the bar docks: full width on the window's bottom edge, as the sheet's foot, in --bg so it
   runs on into Safari's toolbar, which takes the page's background colour. Analyse's tray docks it too, as its foot. */
.explorer-overlay:has(.bottom-sheet) .phone-bottom-row,
.explorer-overlay:has(.dial-tray) .phone-bottom-row {
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(3rem + env(safe-area-inset-bottom));
  padding-bottom: env(safe-area-inset-bottom);
  border-width: 1px 0 0;
  border-radius: 0;
  background: var(--bg);
}
@media (prefers-reduced-motion: reduce) {
  .phone-bottom-row {
    transition: none;
  }
}
/* The sheets open from the bar's top edge, not over it. */
.explorer-overlay:has(.phone-bottom-row) :deep(.bottom-sheet) {
  --sheet-floor: calc(3rem + env(safe-area-inset-bottom));
  --sheet-inset: 0px;
}
/* A sheet being dragged or fully open rises over the header (its pills go up to 30); it drops back only once it has
   slid clear. At rest lower down it stays under the header, whose menus open over it. */
.explorer-overlay {
  transition: z-index 0s var(--dur-slow);
}
.explorer-overlay:has(.bottom-sheet:is(.dragging, [data-sheet-full]):not(.sheet-leave-active)) {
  z-index: 40;
  transition-delay: 0s;
}
/* Dims the map and header behind a fully open sheet: under the sheets (Near me's sits in a layer at 10). */
.explorer-overlay::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 9;
  background: rgb(0 0 0 / 0.55); /* as the share card's backdrop */
  opacity: 0;
  transition: opacity var(--dur-slow) var(--ease);
}
.explorer-overlay:has(.bottom-sheet[data-sheet-full]:not(.sheet-leave-active))::before {
  opacity: 1;
  pointer-events: auto;
}
.list-btn {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  padding: 0 1rem;
}
.list-btn svg {
  flex-shrink: 0;
  transition: transform var(--dur-fast) var(--ease);
}
/* The chevron points down while its list is open: tap to tuck it away. */
.list-btn[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.locate-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 3.25rem;
}
/* A hairline sets the pair of icons apart from the results label. */
.locate-btn::before {
  content: '';
  position: absolute;
  inset: 0.625rem auto 0.625rem 0;
  width: 1px;
  background: var(--border);
}
/* Reading the location: dimmed until it is found or refused. */
.locate-btn[aria-busy='true'] {
  opacity: 0.6;
}
.filters-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 3rem;
}
.filters-btn[aria-expanded='true'] {
  color: var(--accent);
}
.active-dot {
  position: absolute;
  top: 0.8125rem;
  right: 0.75rem;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--accent);
}

.bottom-dock {
  width: 16.5rem; /* the legend's 15rem (its longest line, "Closest are about 10,000 km north-west.") plus padding */
  isolation: isolate;
  /* Above the rail and its flyout where a short window makes them meet; below the panels (z-20). */
  z-index: 1;
}
/* An open flyout is what you're working in, so it goes above the dock; a tall dock would otherwise hide its last rows. */
.rail-region:has(.flyout) {
  z-index: 2;
}
/* The dock's surface sits on its own layer, above the stash tab (z -10) but below the legend. */
.bottom-dock::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border: 1px solid var(--border);
  border-radius: inherit;
  background: color-mix(in srgb, var(--surface) 95%, transparent);
  /* No backdrop blur: under a 95% fill it barely shows, yet it is redrawn every map frame. */
  box-shadow: var(--shadow);
}

/* A tab on the dock's right edge slides it off-screen, leaving the tab visible. */
.bottom-dock {
  transition: transform var(--dur-fast) var(--ease);
}
.bottom-dock.stashed {
  transform: translateX(calc(-100% - var(--edge-left)));
}
/* Under an open sheet the stash tab has nothing to show, and iOS Safari can paint the slid dock's layer over the
   sheet despite its z-index; so once the slide ends, the dock and its tab are hidden outright. */
.bottom-dock.covered {
  visibility: hidden;
  transition:
    transform var(--dur-fast) var(--ease),
    visibility 0s var(--dur-fast);
}
@media (prefers-reduced-motion: reduce) {
  .bottom-dock,
  .bottom-dock.covered {
    transition: none;
  }
}

/* The legend dock sits above the bottom bar (0.5rem over its top), and above Analyse's tray while it shows. */
@media (max-width: 767.98px) {
  .explorer-overlay:has(.phone-bottom-row) .bottom-dock {
    bottom: calc(var(--phone-bar-top) + 0.5rem);
  }
  .explorer-overlay:has(.dial-tray) .bottom-dock {
    bottom: calc(var(--phone-bar-top) + var(--dial-tray-height) + 0.5rem);
  }
}
/* The docked bar's top, so the tray sits on it and the legend and map controls stay above the tray. */
:global(.app-shell:has(.dial-tray)) {
  --phone-bar-top: calc(3rem + env(safe-area-inset-bottom));
}
/* Below the sheets (z-20), so an open one covers the tray rather than the tray its foot. */
.phone-tray {
  bottom: var(--phone-bar-top);
  z-index: 19;
}

/* The rail's region spans the map's height; only the rail and flyout take clicks. */
.rail-region {
  /* Rail (3rem + borders) plus gaps, so the flyout never reaches the right edge. */
  --flyout-max: calc(100vw - 5.75rem - var(--edge-left));
}

/* In the panel header, pushed right beside the close button. */
.clear-all {
  margin-left: auto;
  height: 2.75rem;
  padding: 0 0.75rem;
  color: var(--text);
  font-size: 0.9375rem;
  white-space: nowrap;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}
@media (min-width: 640px) {
  .clear-all {
    height: 2rem;
  }
}

/* Desktop: the status note stays centred on the map beside an open side panel, moving with SidePanel's slide as it
   opens, closes or is tucked aside (a closing panel stays in the page while it slides out, so it no longer counts). */
@media (min-width: 768px) {
  .bar-status {
    transition:
      top var(--dur) var(--ease),
      margin-left var(--dur-slow) var(--ease);
  }
  .explorer-overlay:has(.side-panel:not(.collapsed, .slide-leave-active)) .bar-status {
    margin-left: calc(-1 * (var(--panel-width) + 0.75rem) / 2);
    /* Keeps a long note from running under the panel or rail. */
    --map-status-max-width: calc(100vw - var(--panel-width) - 8rem);
  }
  /* The search ends 18rem right of the page's middle, so on a narrower window the open panel would cover the filter
     summary under its end: move it left by as much as they overlap. */
  :global(.app-shell .filter-summary) {
    transition: margin-right var(--dur-slow) var(--ease);
  }
  :global(.app-shell:has(.side-panel:not(.collapsed, .slide-leave-active)) .filter-summary) {
    margin-right: clamp(0px, var(--panel-width) + 19.5rem - 50vw, 14rem);
  }
  .panel-open .rail-region {
    --flyout-max: calc(100vw - var(--panel-width) - 6rem - var(--edge-left) - var(--edge-right));
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--dur-slow) var(--ease);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
