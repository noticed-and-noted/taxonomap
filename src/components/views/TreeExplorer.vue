<script setup lang="ts">
/**
 * Tree of Life browser (client:only). Baked kingdom→order levels, live
 * lazy-loading below; blocks or sunburst; records vs species sizing. Desktop
 * (TreeDesktopLayout) and phones, upright or on their side (TreePhoneLayout),
 * are two frames over the same state.
 * Selecting a node only moves the tree; it leaves the shared taxon filter
 * alone ("view on map" applies it). The child list is the keyboard path and data-table fallback.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import GbifStatusLink from '~/components/atoms/GbifStatusLink.vue';
import TreeDesktopLayout from '~/components/organisms/tree/TreeDesktopLayout.vue';
import TreeLayoutMenu from '~/components/organisms/tree/TreeLayoutMenu.vue';
import TreePhoneLayout from '~/components/organisms/tree/TreePhoneLayout.vue';
import { LANDSCAPE_PHONE_QUERY, SHEET_QUERY } from '~/lib/breakpoints';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import { classifyError, getSpecies, type UiErrorKind, type UsableImage } from '~/lib/gbif';
import { leadPhoto } from '~/lib/photos/taxon-photos';
import {
  findNode,
  isExpandable,
  loadBakedTree,
  loadChildren,
  loadLiveTree,
  resolve,
  ROOT_KEY,
  type TreeNode,
} from '~/lib/tree/model';
import type { TreeLayout } from '~/lib/tree/groups';
import { shownWithinNotice } from '~/lib/tree/notice';
import { treeStats } from '~/lib/tree/stats';
import { $taxonKey } from '~/stores/explorer';
import { $treeFocus, $treeLayout, $treeMetric, $treeSheetSnap, TREE_SHEET } from '~/stores/tree';

const focusKey = useStore($treeFocus);
const storedLayout = useStore($treeLayout);
const metric = useStore($treeMetric);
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
const error = ref<UiErrorKind | 'no-data' | null>(null);
const photo = shallowRef<UsableImage | null>(null);
/** The photo is still being looked up. */
const isPhotoPending = ref(false);
/** Why the tree opened on another group than the one a search or link asked for. */
const notice = ref<string | null>(null);
/** A phone upright (or a window as narrow), and a phone on its side: both take the phone layout. */
const isNarrow = ref(false);
const isLandscapePhone = ref(false);
const isPhone = computed(() => isNarrow.value || isLandscapePhone.value);
let sheetQuery: MediaQueryList | undefined;
let landscapeQuery: MediaQueryList | undefined;

/** Desktop's choice only: phones always have Blocks. */
const layout = computed({
  get: () => storedLayout.value,
  set: (nextLayout: TreeLayout) => $treeLayout.set(nextLayout),
});
const detail = computed(() => selected.value ?? focus.value);
const statCells = computed(() => {
  // The tree isn't reactive: a group's sub-groups arriving changes its figures.
  void version.value;
  if (!detail.value) return [];
  const isLoading = detail.value.key === loadingKey.value;
  return treeStats(detail.value, metric.value, isLoading).map((cell) => ({ ...cell, loadingLabel: cell.label }));
});
const LOAD_FAILED = 'Some levels could not be loaded. Try again in a moment.';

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
  notice.value = null;
  error.value = null;
  const wanted = focusKey.value ?? (taxonKey.value && !focus.value ? taxonKey.value : null);
  if (wanted === null || wanted === ROOT_KEY) {
    focus.value = rootNode;
    selected.value = null;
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
    await openOn(node);
    if (node.key !== wanted) notice.value = shownWithinNotice(await getSpecies(wanted).catch(() => undefined), node);
  } catch (failure) {
    error.value = classifyError(failure);
    // Without a focus the page would show its loading state for good; open at the top instead.
    focus.value ??= rootNode;
  } finally {
    loadingKey.value = null;
    isJumping.value = false;
  }
}

/** Opens the tree on a node and selects it: inside it when it has sub-groups (loading them first), else in its parent. */
async function openOn(node: TreeNode) {
  if (isExpandable(node) && !node.loaded) {
    await loadChildren(node);
    version.value++;
  }
  focus.value = node.children?.length ? node : (node.parent ?? root.value);
  selected.value = node;
}

/** Raises an upright phone's sheet to half height, unless it is open already. */
function openSheet() {
  if (isNarrow.value && $treeSheetSnap.get() === TREE_SHEET.closed) $treeSheetSnap.set(TREE_SHEET.half);
}

/**
 * Selects a node, and moves the tree into it when it has sub-groups (loading them first). One with none, such as a
 * species, has only its details to show, so a phone opens them.
 */
async function pick(node: TreeNode) {
  notice.value = null;
  error.value = null;
  selected.value = node;
  if (!isExpandable(node)) {
    openSheet();
    return;
  }
  if (!node.loaded) {
    loadingKey.value = node.key;
    try {
      await loadChildren(node);
      version.value++;
    } catch (failure) {
      error.value = classifyError(failure);
      return;
    } finally {
      if (loadingKey.value === node.key) loadingKey.value = null;
    }
  }
  // Another group was picked while this one loaded: stay with that one.
  if (selected.value !== node) return;
  if (node.children?.length) {
    focus.value = node;
    $treeFocus.set(node.key);
  } else {
    openSheet();
  }
}

/**
 * Moves the tree up to the focus's parent, selecting it so the details show the level you're on. While a group is
 * still opening, the level it was opened from is the one above.
 */
function up() {
  const levelAbove = loadingKey.value === null ? focus.value?.parent : focus.value;
  if (levelAbove) goTo(levelAbove);
}

/** Moves the tree to a breadcrumb, selecting it. */
function goTo(node: TreeNode) {
  notice.value = null;
  error.value = null;
  loadingKey.value = null;
  focus.value = node;
  selected.value = node.key === ROOT_KEY ? null : node;
  $treeFocus.set(node.key === ROOT_KEY ? null : node.key);
}

// Photo for the selected node: fetched on click, never on hover.
watch(selected, async (node) => {
  photo.value = null;
  isPhotoPending.value = false;
  if (!node || node.rank === 'ROOT') return;
  isPhotoPending.value = true;
  // The photo is decoration; without it the details still stand.
  const image = await leadPhoto({ key: node.key, rank: RANK_BY_CODE[node.rank] }).catch(() => null);
  if (selected.value !== node) return;
  photo.value = image ?? null;
  isPhotoPending.value = false;
});

// Back/forward, and header-search picks (which move the tree, not the filter). A pick here has already moved it.
watch(focusKey, (key) => {
  if (!root.value) return;
  const known = findNode(root.value, key ?? ROOT_KEY);
  if (known && known === focus.value && (known === root.value || known === selected.value)) return;
  if (known?.children?.length) goTo(known);
  else void syncFocus();
});

/** Follows the screen as it is resized or turned. */
function onScreenChange() {
  isNarrow.value = !!sheetQuery?.matches;
  isLandscapePhone.value = !!landscapeQuery?.matches;
}

onMounted(() => {
  sheetQuery = window.matchMedia(SHEET_QUERY);
  landscapeQuery = window.matchMedia(LANDSCAPE_PHONE_QUERY);
  onScreenChange();
  sheetQuery.addEventListener('change', onScreenChange);
  landscapeQuery.addEventListener('change', onScreenChange);
  void build();
});
onBeforeUnmount(() => {
  sheetQuery?.removeEventListener('change', onScreenChange);
  landscapeQuery?.removeEventListener('change', onScreenChange);
});
</script>

<template>
  <!-- A header pill at the search's right. -->
  <Teleport v-if="!isPhone" defer to="#header-map">
    <TreeLayoutMenu v-model="layout" />
  </Teleport>

  <section class="tree-explorer relative h-full" aria-labelledby="tree-h">
    <div v-if="error && !root" class="grid h-full place-items-center" role="alert">
      <div class="text-center">
        <h1 id="tree-h" class="mb-3 font-display text-2xl">Tree of Life</h1>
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

    <component
      :is="isPhone ? TreePhoneLayout : TreeDesktopLayout"
      v-else
      v-bind="isPhone ? { isLandscape: isLandscapePhone } : { root, layout }"
      :focus="isJumping ? null : focus"
      :detail="detail"
      :children="children"
      :stat-cells="statCells"
      :notice="notice"
      :photo="photo"
      :is-photo-pending="isPhotoPending"
      :version="version"
      :metric="metric"
      :selected-key="markedKey"
      :loading-key="loadingKey"
      @pick="pick"
      @go="goTo"
      @up="up"
    >
      <template #chart-note
        ><p v-if="error" class="load-note" role="status">{{ LOAD_FAILED }}</p></template
      >
    </component>
  </section>
</template>

<style scoped>
.load-note {
  position: absolute;
  bottom: 0.5rem;
  left: 0.5rem;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text-muted);
  font-size: 0.75rem;
}
</style>
