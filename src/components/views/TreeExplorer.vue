<script setup lang="ts">
/**
 * Tree of Life browser (client:only). Baked kingdom→order levels, live
 * lazy-loading below; sunburst or icicle (icicle by default on narrow
 * screens); records vs species sizing. Below 768px the details are a sheet
 * along the foot of the page, its bar naming the picked group.
 * Selecting a node only moves the tree; it leaves the shared taxon filter
 * alone ("view on map" applies it). The child list is the keyboard path and data-table fallback.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import GbifStatusLink from '~/components/atoms/GbifStatusLink.vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import PanelFoot from '~/components/atoms/PanelFoot.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import StatsStrip from '~/components/molecules/StatsStrip.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import TreeBreadcrumbs from '~/components/organisms/tree/TreeBreadcrumbs.vue';
import TreeChart from '~/components/organisms/tree/TreeChart.vue';
import TreeChildList from '~/components/organisms/tree/TreeChildList.vue';
import TreeNodeDetails from '~/components/organisms/tree/TreeNodeDetails.vue';
import TreeNodeLinks from '~/components/organisms/tree/TreeNodeLinks.vue';
import TreePhoneSheet, { SHEET_BAR_PX, SHEET_HALF_SHARE } from '~/components/organisms/tree/TreePhoneSheet.vue';
import TreePanelSkeleton from '~/components/organisms/tree/TreePanelSkeleton.vue';
import TreeSkeleton from '~/components/organisms/tree/TreeSkeleton.vue';
import TreeViewMenus from '~/components/organisms/tree/TreeViewMenus.vue';
import { PHONE_QUERY, SHEET_QUERY } from '~/lib/breakpoints';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import { classifyError, type UiErrorKind, type UsableImage } from '~/lib/gbif';
import { leadPhoto } from '~/lib/photos/taxon-photos';
import { loadSpeciesManifest } from '~/lib/species/links';
import {
  findNode,
  isExpandable,
  loadBakedTree,
  loadChildren,
  loadLiveTree,
  pathTo,
  resolve,
  ROOT_KEY,
  type TreeNode,
} from '~/lib/tree/model';
import { treeStats } from '~/lib/tree/stats';
import { $taxonKey } from '~/stores/explorer';
import { $treeFocus, $treeLayout, $treeMetric } from '~/stores/tree';

const focusKey = useStore($treeFocus);
const layoutPref = useStore($treeLayout);
const storedMetric = useStore($treeMetric);
const taxonKey = useStore($taxonKey);

const root = shallowRef<TreeNode | null>(null);
const focus = shallowRef<TreeNode | null>(null);
const selected = shallowRef<TreeNode | null>(null);
const version = ref(0);
const loadingKey = ref<number | null>(null);
/**
 * While the tree finds a group named by the URL or a search pick, loading the levels between:
 * the page shows its loading state. Opening a group from the chart or list has its own.
 */
const isJumping = ref(false);
/** The group under the pointer, in the chart or the list; each lights it in the other. */
const hoverKey = ref<number | null>(null);
const error = ref<UiErrorKind | 'no-data' | null>(null);
const photo = shallowRef<UsableImage | null>(null);
/** From the click until the photo has drawn (or there turns out to be none): shows the skeleton. */
const isPhotoLoading = ref(false);
const narrow = ref(false);
/** Below 768px: the details are the phone sheet rather than the side panel. */
const isSheet = ref(false);
const SHEET_HALF = 1;
const SHEET_FULL = 2;
/** The phone sheet's snap: 0 its bar alone, then half and full height. */
const sheetSnap = ref(0);
/**
 * Room kept under the chart on phones: the sheet's bar, or half the page while it is raised (at full height it covers
 * the chart, which keeps its half-height size underneath). Less the page's bottom padding and the gap above.
 */
const sheetRoom = computed(() =>
  sheetSnap.value === 0
    ? `calc(${SHEET_BAR_PX}px - 1.5rem)`
    : `calc(${SHEET_HALF_SHARE} * (100dvh - var(--header-offset)) - 1.5rem)`,
);
let mediaQuery: MediaQueryList | undefined;
let sheetQuery: MediaQueryList | undefined;

/** The chosen layout, or the screen's default; choosing one stores it. */
const layout = computed({
  get: () => (layoutPref.value === 'auto' ? (narrow.value ? 'icicle' : 'sunburst') : layoutPref.value),
  set: (nextLayout: 'sunburst' | 'icicle') => $treeLayout.set(nextLayout),
});
const metric = computed({
  get: () => storedMetric.value,
  set: (nextMetric: 'records' | 'species') => $treeMetric.set(nextMetric),
});
const crumbs = computed(() => (focus.value ? pathTo(focus.value) : []));
const detail = computed(() => selected.value ?? focus.value);
const statCells = computed(() =>
  detail.value ? treeStats(detail.value, metric.value).map((cell) => ({ ...cell, loadingLabel: cell.label })) : [],
);
/** The details window's title and, after it, the open level's nearest ancestors. */
const focusTitle = computed(() => (focus.value ? (focus.value.common ?? focus.value.name) : ''));
const PATH_PARTS = 2;
const pathSubtitle = computed(() =>
  crumbs.value
    .slice(0, -1)
    .slice(-PATH_PARTS)
    .map((node) => node.common ?? node.name),
);

/**
 * The pick to mark in the chart and list: only one that stays a slice. A group being opened
 * (loading, or the new centre the chart zooms into) would flash the selected state otherwise.
 */
const markedKey = computed(() => {
  const picked = selected.value;
  if (!picked || picked === focus.value || picked.key === loadingKey.value) return null;
  return picked.key;
});
const children = computed(() => {
  void version.value;
  return [...(focus.value?.children ?? [])].sort((left, right) => metricOf(right) - metricOf(left));
});
const metricOf = (node: TreeNode) => (metric.value === 'records' ? node.records : node.species);

/** Loads the baked tree and moves to the focus in the URL. */
async function build() {
  error.value = null;
  const fresh = await loadBakedTree().then((baked) => baked ?? loadLiveTree().catch(() => null));
  if (!fresh) {
    error.value = 'no-data';
    return;
  }
  root.value = fresh;
  version.value++;
  await syncFocus();
}

/** Bring the view in line with ?focus= (and ?taxon= on first load). */
async function syncFocus() {
  const rootNode = root.value;
  if (!rootNode) return;
  const wanted = focusKey.value ?? (taxonKey.value && !focus.value ? taxonKey.value : null);
  if (wanted === null || wanted === ROOT_KEY) {
    focus.value = rootNode;
    return;
  }
  loadingKey.value = wanted;
  isJumping.value = true;
  try {
    const node = await resolve(rootNode, wanted);
    version.value++;
    if (!node) {
      focus.value = rootNode;
      return;
    }
    if (isExpandable(node)) {
      if (!node.loaded) await loadChildren(node);
      version.value++;
      focus.value = node.children?.length ? node : (node.parent ?? rootNode);
    } else {
      focus.value = node.parent ?? rootNode;
    }
    if (node.key === taxonKey.value || node.key === focusKey.value) selected.value = node;
  } catch (failure) {
    error.value = classifyError(failure);
    // Without a focus the page would show its loading state for good; open at the top instead.
    focus.value ??= rootNode;
  } finally {
    loadingKey.value = null;
    isJumping.value = false;
  }
}

/** Selects a node, and moves the tree into it when it has sub-groups (loading them first). */
async function pick(node: TreeNode) {
  selected.value = node;
  if (!isExpandable(node)) return;
  if (!node.loaded) {
    loadingKey.value = node.key;
    try {
      await loadChildren(node);
      version.value++;
    } catch (failure) {
      error.value = classifyError(failure);
      return;
    } finally {
      loadingKey.value = null;
    }
  }
  if (node.children?.length) {
    focus.value = node;
    $treeFocus.set(node.key);
  }
}

/** Moves the tree up to the focus's parent, selecting it so the details show the level you're on. */
function up() {
  const parentNode = focus.value?.parent;
  if (parentNode) goTo(parentNode);
}

/** Esc in the panel goes up a level, as its foot says; in the filter box it is left to clear the filter. */
function upOnEscape(event: KeyboardEvent) {
  if (event.target instanceof HTMLInputElement) return;
  up();
}

/** Moves the tree to a breadcrumb, selecting it. */
function goTo(node: TreeNode) {
  focus.value = node;
  selected.value = node.key === ROOT_KEY ? null : node;
  $treeFocus.set(node.key === ROOT_KEY ? null : node.key);
}

// Photo for the selected node: fetched on click, never on hover.
watch(selected, async (node) => {
  photo.value = null;
  isPhotoLoading.value = Boolean(node && node.rank !== 'ROOT');
  if (!node || node.rank === 'ROOT') return;
  try {
    const image = await leadPhoto({ key: node.key, rank: RANK_BY_CODE[node.rank] });
    if (selected.value !== node) return;
    photo.value = image ?? null;
    if (!image) isPhotoLoading.value = false;
  } catch {
    // The photo is decoration; without it the details still stand.
    if (selected.value === node) isPhotoLoading.value = false;
  }
});

// A hovered group from the last level would light nothing, or the wrong thing, in the next.
watch(focus, () => (hoverKey.value = null));

// A group opened from the full sheet drops it to half, so the chart shows the level it moved to.
watch(focus, () => {
  if (sheetSnap.value === SHEET_FULL) sheetSnap.value = SHEET_HALF;
});

// Back/forward, and header-search picks (which move the tree, not the filter).
watch(focusKey, (key) => {
  if (!root.value) return;
  if ((key ?? ROOT_KEY) === focus.value?.key) return;
  const known = key === null ? root.value : findNode(root.value, key);
  if (known && (known === root.value || known.children?.length)) focus.value = known;
  else void syncFocus();
});

/** Follows the screen crossing the narrow and sheet widths. */
function onWidthChange() {
  narrow.value = !!mediaQuery?.matches;
  isSheet.value = !!sheetQuery?.matches;
}

onMounted(() => {
  mediaQuery = window.matchMedia(PHONE_QUERY);
  sheetQuery = window.matchMedia(SHEET_QUERY);
  onWidthChange();
  mediaQuery.addEventListener('change', onWidthChange);
  sheetQuery.addEventListener('change', onWidthChange);
  void loadSpeciesManifest();
  void build();
});
onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onWidthChange);
  sheetQuery?.removeEventListener('change', onWidthChange);
});

/**
 * A node's share of its siblings together by the chosen metric, 0 to 1. Not of the parent's own
 * count: that also holds records filed at the parent itself, so the list's shares wouldn't add up.
 */
const share = (node: TreeNode) => {
  const siblings = node.parent?.children ?? [];
  const total = siblings.reduce((subtotal, sibling) => subtotal + metricOf(sibling), 0);
  return total ? metricOf(node) / total : 0;
};
</script>

<template>
  <section
    class="tree-explorer relative mx-auto flex h-full max-w-7xl flex-col gap-3 px-3 pb-3 pt-6 sm:px-5 md:grid md:h-full md:grid-cols-[minmax(0,1fr)_22rem] lg:grid-cols-[minmax(0,1fr)_26rem] md:grid-rows-[auto_minmax(0,1fr)] md:gap-x-4"
    aria-labelledby="tree-h"
  >
    <!-- Header pills at the search's right; on phones (.on-phones keeps them there) their icons alone. -->
    <Teleport defer to="#header-map">
      <div class="on-phones flex h-full gap-2">
        <TreeViewMenus v-model:metric="metric" v-model:layout="layout" :is-compact="narrow" />
      </div>
    </Teleport>

    <!-- From 768px the details panel runs the page's full height at the right, beside the title, path and chart. -->
    <h1 id="tree-h" class="font-display text-2xl md:col-start-1">Tree of Life</h1>

    <!-- From 768px the panel's title bar and rank pills carry the path. -->
    <TreeBreadcrumbs class="md:hidden" :crumbs="crumbs" @go="goTo" />

    <div v-if="error && !root" class="grid flex-1 place-items-center md:col-span-2" role="alert">
      <div class="text-center">
        <p class="text-muted">
          <template v-if="error === 'no-data'">The tree data could not be loaded.</template>
          <template v-else-if="error === 'unavailable'">GBIF is busy right now. <GbifStatusLink /></template>
          <template v-else>Something went wrong.</template>
        </p>
        <button type="button" class="mt-3 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-contrast" @click="build">
          Try again
        </button>
      </div>
    </div>

    <div
      v-else-if="!root || !focus || isJumping"
      class="flex min-h-0 flex-1 flex-col gap-3 md:contents"
      role="status"
      aria-label="Loading the tree"
    >
      <div class="relative min-h-0 flex-1 md:col-start-1 md:h-auto md:min-h-[22rem]">
        <TreeSkeleton :layout="layout" :narrow="narrow" />
      </div>
      <div
        class="shrink-0 md:col-start-2 md:row-span-2 md:row-start-1 md:h-auto"
        :style="isSheet ? { height: sheetRoom } : undefined"
      >
        <TreePanelSkeleton :is-sheet="isSheet" />
      </div>
    </div>

    <div v-else class="flex min-h-0 flex-1 flex-col gap-3 md:contents">
      <div class="relative min-h-0 flex-1 md:col-start-1 md:h-auto md:min-h-[22rem]">
        <TreeChart
          :root="root"
          :focus="focus"
          :version="version"
          :metric="metric"
          :layout="layout"
          :selected-key="markedKey"
          :loading-key="loadingKey"
          :hover-key="hoverKey"
          @pick="pick"
          @up="up"
          @hover="hoverKey = $event"
        />
        <p
          v-if="error"
          class="absolute bottom-2 left-2 rounded-md bg-surface px-3 py-1.5 text-xs text-muted shadow-panel"
          role="status"
        >
          Some levels could not be loaded. Try again in a moment.
        </p>
      </div>

      <template v-if="isSheet">
        <div class="shrink-0" :style="{ height: sheetRoom }" aria-hidden="true" />
        <TreePhoneSheet v-model:snap="sheetSnap" label="Details">
          <template #summary>
            <TreeNodeDetails
              v-if="detail"
              :node="detail"
              :photo="photo"
              :is-photo-loading="isPhotoLoading"
              :metric="metric"
              :share="share(detail)"
              is-compact
              @photo-settled="isPhotoLoading = false"
            />
          </template>
          <TreeNodeLinks v-if="detail && detail.rank !== 'ROOT'" :node="detail" />
          <!-- The results container folds the stats strip to one line in the short sheet, as Explore's does. -->
          <div class="-mx-4 flex min-h-0 flex-1 flex-col [container:results/size]">
            <StatsStrip class="border-t border-border" :cells="statCells" />
            <div class="flex min-h-0 flex-1 flex-col px-4">
              <TreeChildList
                :focus="focus"
                :children="children"
                :metric="metric"
                :selected-key="markedKey"
                :loading-key="loadingKey"
                :hover-key="hoverKey"
                @pick="pick"
                @go="goTo"
                @hover="hoverKey = $event"
              />
            </div>
          </div>
        </TreePhoneSheet>
      </template>

      <aside
        v-else
        class="flex flex-col rounded-lg border border-border-strong bg-surface shadow-panel md:col-start-2 md:row-span-2 md:row-start-1 md:min-h-0 md:overflow-hidden"
        aria-label="Details"
        @keydown.esc="upOnEscape"
      >
        <WindowHeader :title="focusTitle" :subtitle="pathSubtitle" heading-tag="h2">
          <template v-if="focus.parent" #leading>
            <QuietIconButton icon="chevron-left" label="Up a level" @click="up" />
          </template>
        </WindowHeader>
        <div class="flex flex-col gap-4 p-4">
          <TreeNodeDetails
            v-if="detail"
            :node="detail"
            :photo="photo"
            :is-photo-loading="isPhotoLoading"
            :metric="metric"
            :share="share(detail)"
            @photo-settled="isPhotoLoading = false"
          />
        </div>
        <StatsStrip class="border-t border-border" :cells="statCells" />
        <div class="flex min-h-0 flex-1 flex-col px-4">
          <TreeChildList
            :focus="focus"
            :children="children"
            :metric="metric"
            :selected-key="markedKey"
            :loading-key="loadingKey"
            :hover-key="hoverKey"
            @pick="pick"
            @go="goTo"
            @hover="hoverKey = $event"
          />
        </div>
        <PanelFoot>
          <span class="truncate">Pick a group to look inside</span>
          <template #hints>
            <span class="flex items-center gap-1"><KeyHint keys="↵" />Open</span>
            <span v-if="focus.parent" class="flex items-center gap-1"><KeyHint keys="esc" />Up a level</span>
          </template>
        </PanelFoot>
      </aside>
    </div>
  </section>
</template>
