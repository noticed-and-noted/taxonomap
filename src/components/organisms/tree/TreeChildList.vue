<script setup lang="ts">
/**
 * The focused group's sub-groups, biggest first by the chosen metric, under a track naming
 * their rank and a filter by name. Each row's bar is its size against the biggest, in its
 * kingdom's colour, with its share of them all. Pointing at a row (or focusing it) lights its
 * slice in the chart, and pointing at a slice lights its row. It is the tree's keyboard path
 * and its data-table fallback.
 */
import { computed, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import TreeRankTrack from '~/components/organisms/tree/TreeRankTrack.vue';
import { useScrollFade } from '~/composables/useScrollFade';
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
      <li v-for="child in visibleChildren" :key="child.key">
        <button
          type="button"
          class="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 rounded-md border px-2.5 py-2 text-left"
          :class="rowClass(child)"
          :aria-current="selectedKey === child.key ? 'true' : undefined"
          @click="emit('pick', child)"
          @pointerenter="emit('hover', child.key)"
          @pointerleave="emit('hover', null)"
          @focus="onKeyboardFocus($event, child)"
          @blur="emit('hover', null)"
        >
          <span class="truncate">
            {{ child.common ?? child.name }}
            <span v-if="child.common" class="sci-name text-sm text-subtle">{{ child.name }}</span>
          </span>
          <span class="text-sm tabular-nums" :title="full(metricOf(child))">{{ compact(metricOf(child)) }}</span>
          <UiIcon v-if="isExpandable(child)" name="chevron-right" class="text-subtle" />
          <span v-else />
          <span class="col-span-2 flex items-center gap-2">
            <span class="h-1.5 flex-1 rounded-sm bg-surface-3" aria-hidden="true">
              <span
                class="block h-full rounded-sm"
                :style="{ width: barWidth(child), backgroundColor: colourOf(child) }"
              />
            </span>
            <span class="w-13 text-right text-xs tabular-nums text-muted">{{ percent(shareOf(child)) }}</span>
          </span>
        </button>
      </li>
    </ol>
    <p v-if="!children.length && !opening" class="text-xs text-subtle">No sub-groups with records.</p>
    <p v-else-if="!visibleChildren.length && !opening" class="text-xs text-subtle">
      No {{ noun }} match “{{ groupQuery }}”.
      <button type="button" class="text-text underline" @click="groupQuery = ''">Clear filter</button>
    </p>
  </div>
</template>
