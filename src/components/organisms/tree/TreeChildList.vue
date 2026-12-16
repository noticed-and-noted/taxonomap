<script setup lang="ts">
/**
 * The focused group's sub-groups, biggest first by the chosen metric, under a track naming
 * their rank and a filter by name. Each row's bar is its size against the biggest, in its
 * kingdom's colour, with its share of them all. Pointing at a row (or focusing it) lights its
 * slice in the chart, and pointing at a slice lights its row. It is the tree's keyboard path
 * and its data-table fallback.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import EnlargeablePhoto from '~/components/organisms/photos/EnlargeablePhoto.vue';
import TreeRankTrack from '~/components/organisms/tree/TreeRankTrack.vue';
import { useLeadPhotos } from '~/composables/useLeadPhotos';
import { useScrollFade } from '~/composables/useScrollFade';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import { normalise } from '~/lib/data/name-index';
import { capitalise, compact, full, percent } from '~/lib/format';
import { colourOf } from '~/lib/tree/colours';
import { isExpandable, NEXT_RANK, type TreeNode } from '~/lib/tree/model';
import { countLine, listNoun, pluralOf, rankSteps } from '~/lib/tree/ranks';

const props = defineProps<{
  focus: TreeNode;
  /** The focus's children, sorted biggest first. */
  children: readonly TreeNode[];
  metric: 'records' | 'species';
  selectedKey: number | null;
  /** The group whose own children are loading. */
  loadingKey: number | null;
  /** The group under the pointer, here or in the chart. */
  hoverKey: number | null;
}>();
const emit = defineEmits<{ pick: [node: TreeNode]; go: [node: TreeNode]; hover: [key: number | null] }>();

const SKELETON_ROWS = [55, 40, 48];

const groupQuery = ref('');
const list = ref<HTMLElement>();
const { fadeTop, fadeBottom, update: updateFade } = useScrollFade(list);

const metricOf = (node: TreeNode) => (props.metric === 'records' ? node.records : node.species);

/** A row picked whose children are loading: the list is about to become its children. */
const opening = computed(() =>
  props.children.find((child) => child.key === props.loadingKey && isExpandable(child) && !child.loaded),
);
const steps = computed(() => rankSteps(opening.value ?? props.focus));
const openingRank = computed(() => opening.value && NEXT_RANK[opening.value.rank]);
const noun = computed(() => (openingRank.value ? pluralOf(openingRank.value) : listNoun(props.children)));
const total = computed(() => props.children.reduce((sum, child) => sum + metricOf(child), 0));
const largest = computed(() => Math.max(1, ...props.children.map(metricOf)));

const visibleChildren = computed(() => {
  const needle = normalise(groupQuery.value);
  if (!needle) return props.children;
  return props.children.filter((child) => normalise(`${child.common ?? ''} ${child.name}`).includes(needle));
});

/** Rows scrolled into view: a lead photo above species costs a request each, so only these are looked up. */
const shownKeys = ref(new Set<number>());
const rowObserver = new IntersectionObserver((entries) => {
  const keys = new Set(shownKeys.value);
  for (const entry of entries) {
    if (entry.isIntersecting) keys.add(Number((entry.target as HTMLElement).dataset.key));
  }
  shownKeys.value = keys;
});
onBeforeUnmount(() => rowObserver.disconnect());

/** Starts watching a row for the scroll box; a row that goes is dropped by the observer itself. */
function watchRow(element: unknown) {
  if (element instanceof HTMLElement) rowObserver.observe(element);
}

const { images, isPending } = useLeadPhotos(() =>
  props.children.flatMap((child) =>
    child.rank !== 'ROOT' && shownKeys.value.has(child.key) ? [{ key: child.key, rank: RANK_BY_CODE[child.rank] }] : [],
  ),
);

const summary = computed(() => {
  if (openingRank.value) return `Loading ${noun.value}…`;
  return countLine(props.children, groupQuery.value ? visibleChildren.value.length : undefined);
});

/** The row's bar against the biggest row, as a CSS width. */
const barWidth = (node: TreeNode) => `${(metricOf(node) / largest.value) * 100}%`;
const shareOf = (node: TreeNode) => (total.value ? metricOf(node) / total.value : 0);

/** Lights a row's slice when the keyboard reaches it; a click's focus would keep it lit after the pointer left. */
function onKeyboardFocus(event: FocusEvent, node: TreeNode) {
  if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) emit('hover', node.key);
}

/** Selected rows keep the selected state; a row lit from the chart looks hovered. */
function rowClass(node: TreeNode): string {
  if (props.selectedKey === node.key) return 'border-accent bg-accent-soft';
  if (props.hoverKey === node.key) return 'border-transparent bg-surface-2';
  return 'border-transparent hover:bg-surface-2';
}

// A filter typed for one group means nothing in the next.
watch(
  () => props.focus,
  () => (groupQuery.value = ''),
);
watch(visibleChildren, updateFade, { flush: 'post' });
</script>

<template>
  <div class="-mx-4 flex min-h-0 flex-1 flex-col border-t border-border px-4 pt-4">
    <h3 class="sr-only">{{ capitalise(noun) }} in {{ focus.common ?? focus.name }}</h3>
    <TreeRankTrack :steps="steps" @go="emit('go', $event)" />
    <p class="mt-4 text-[0.8125rem] tabular-nums text-subtle" aria-live="polite">{{ summary }}</p>
    <div class="mt-2">
      <SearchInput v-model="groupQuery" :placeholder="`Filter ${noun}`" :aria-label="`Filter ${noun}`" />
    </div>
    <!-- Padding gives the rows' focus ring room inside the scroll box. -->
    <ol
      v-if="opening"
      class="mt-2 space-y-1 p-1"
      role="status"
      :aria-label="`Loading the groups in ${opening.common ?? opening.name}`"
    >
      <li v-for="width in SKELETON_ROWS" :key="width" class="space-y-2.5 p-2.5" aria-hidden="true">
        <SkeletonBlock :width="`${width}%`" height="0.875rem" />
        <SkeletonBlock :width="`${width + 25}%`" height="0.375rem" />
      </li>
    </ol>
    <ol
      v-else
      ref="list"
      class="fade-list -mx-1 mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-1"
      :class="{ 'fade-top': fadeTop, 'fade-bottom': fadeBottom }"
      @scroll.passive="updateFade"
    >
      <!-- The photo button can't sit inside the row's button, so it lies over a spacer of the same size. -->
      <li v-for="child in visibleChildren" :key="child.key" :ref="watchRow" :data-key="child.key" class="relative">
        <button
          type="button"
          class="flex min-h-11 w-full items-center gap-3 rounded-md border p-2.5 text-left"
          :class="rowClass(child)"
          :aria-current="selectedKey === child.key ? 'true' : undefined"
          @click="emit('pick', child)"
          @pointerenter="emit('hover', child.key)"
          @pointerleave="emit('hover', null)"
          @focus="onKeyboardFocus($event, child)"
          @blur="emit('hover', null)"
        >
          <span v-if="images.get(child.key)" class="size-14 shrink-0" aria-hidden="true" />
          <SpeciesThumb v-else :image="undefined" :pending="isPending(child.key)" :name="child.name" class="size-14" />
          <span class="min-w-0 flex-1 space-y-1.5">
            <span class="block min-w-0 leading-tight">
              <span class="block truncate">{{ child.common ?? child.name }}</span>
              <span v-if="child.common" class="sci-name mt-0.5 block truncate text-sm text-subtle">{{
                child.name
              }}</span>
            </span>
            <span class="block h-1.5 rounded-sm bg-surface-3" aria-hidden="true">
              <span
                class="block h-full rounded-sm"
                :style="{ width: barWidth(child), backgroundColor: colourOf(child) }"
              />
            </span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-1 text-right tabular-nums">
            <span class="text-sm" :title="full(metricOf(child))">{{ compact(metricOf(child)) }}</span>
            <span class="text-xs text-muted">{{ percent(shareOf(child)) }}</span>
          </span>
          <!-- Only groups that open have a chevron, so leaf rows reach the right edge. -->
          <UiIcon v-if="isExpandable(child)" name="chevron-right" class="shrink-0 text-subtle" />
        </button>
        <EnlargeablePhoto
          v-if="images.get(child.key)"
          :image="images.get(child.key)!"
          :name="child.common ?? child.name"
          class="absolute top-1/2 left-[calc(0.625rem+1px)] size-14 -translate-y-1/2"
        />
      </li>
    </ol>
    <p v-if="!children.length && !opening" class="text-xs text-subtle">No sub-groups with records.</p>
    <p v-else-if="!visibleChildren.length && !opening" class="text-xs text-subtle">
      No {{ noun }} match “{{ groupQuery }}”.
      <button type="button" class="text-text underline" @click="groupQuery = ''">Clear filter</button>
    </p>
  </div>
</template>
