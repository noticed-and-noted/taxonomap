<script setup lang="ts">
/**
 * The focused group's sub-groups, biggest first by the chosen metric until sorted another way, under a track naming
 * their rank (where there is room for it) and a search by name. Each row has its count and its share of them all.
 * Pointing at a row (or focusing it) outlines it in the chart, and pointing at the chart lights its row. It is the
 * tree's data-table fallback.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import UnfoldTransition from '~/components/atoms/UnfoldTransition.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import SortMenu from '~/components/molecules/SortMenu.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import EnlargeablePhoto from '~/components/organisms/photos/EnlargeablePhoto.vue';
import TreeMetricMenu from '~/components/organisms/tree/TreeMetricMenu.vue';
import TreeRankTrack from '~/components/organisms/tree/TreeRankTrack.vue';
import TreeRowsSkeleton from '~/components/organisms/tree/TreeRowsSkeleton.vue';
import { useLeadPhotos } from '~/composables/useLeadPhotos';
import { RANK_BY_CODE } from '~/lib/data/ranks';
import { normalise } from '~/lib/data/name-index';
import { capitalise, compact, full, percent } from '~/lib/format';
import type { ListSort, SortField } from '~/lib/list-sort';
import { groupTotal, sortGroups, type GroupSortField, type TreeMetric } from '~/lib/tree/groups';
import { displayName, isExpandable, NEXT_RANK, type TreeNode } from '~/lib/tree/model';
import { countLine, listNoun, pluralOf, rankSteps } from '~/lib/tree/ranks';

const SORT_FIELDS: Record<GroupSortField, SortField<GroupSortField>> = {
  records: { value: 'records', label: 'Records', ascending: 'Fewest', descending: 'Most', startsDescending: true },
  species: { value: 'species', label: 'Species', ascending: 'Fewest', descending: 'Most', startsDescending: true },
  name: { value: 'name', label: 'Name', ascending: 'A to Z', descending: 'Z to A', startsDescending: false },
};

const props = withDefaults(
  defineProps<{
    focus: TreeNode;
    /** The focus's children, sorted biggest first. */
    children: readonly TreeNode[];
    metric: TreeMetric;
    selectedKey: number | null;
    /** The group whose own children are loading. */
    loadingKey: number | null;
    /** The group under the pointer, here or in the chart. */
    hoverKey: number | null;
    /** Shows the track of ranks over the list. */
    hasTrack?: boolean;
  }>(),
  { hasTrack: true },
);
const emit = defineEmits<{ pick: [node: TreeNode]; go: [node: TreeNode]; hover: [key: number | null] }>();

const groupQuery = ref('');

const metricOf = (node: TreeNode) => (props.metric === 'records' ? node.records : node.species);

/** A row picked whose children are loading: the list is about to become its children. */
const opening = computed(() =>
  props.children.find((child) => child.key === props.loadingKey && isExpandable(child) && !child.loaded),
);
const steps = computed(() => rankSteps(opening.value ?? props.focus));
const openingRank = computed(() => opening.value && NEXT_RANK[opening.value.rank]);
const noun = computed(() => (openingRank.value ? pluralOf(openingRank.value) : listNoun(props.children)));
const total = computed(() => groupTotal(props.focus, props.metric));

/** What the list can sort by: first what the tree is sized by, the order it starts in. Species all count as one. */
const sortFields = computed(() => {
  const isSpecies = props.children.every((child) => child.rank === 'S');
  if (isSpecies) return [SORT_FIELDS.records, SORT_FIELDS.name];
  const other = props.metric === 'records' ? 'species' : 'records';
  return [SORT_FIELDS[props.metric], SORT_FIELDS[other], SORT_FIELDS.name];
});
const startingSort = (): ListSort<GroupSortField> => ({ field: sortFields.value[0]!.value, isDescending: true });
const sort = ref(startingSort());
// The list starts afresh in the tree's own order when that changes; opening a group keeps the sort picked.
watch(
  () => sortFields.value[0]!.value,
  () => (sort.value = startingSort()),
);

const visibleChildren = computed(() => {
  const needle = normalise(groupQuery.value);
  const sorted = sortGroups(props.children, sort.value);
  if (!needle) return sorted;
  return sorted.filter((child) => normalise(`${child.common ?? ''} ${child.name}`).includes(needle));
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

const shareOf = (node: TreeNode) => (total.value ? metricOf(node) / total.value : 0);

/** Lights a row's slice when the keyboard reaches it; a click's focus would keep it lit after the pointer left. */
function onKeyboardFocus(event: FocusEvent, node: TreeNode) {
  if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) emit('hover', node.key);
}

// A filter typed for one group means nothing in the next.
watch(
  () => props.focus,
  () => (groupQuery.value = ''),
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col px-4">
    <h2 class="sr-only">{{ capitalise(noun) }} in {{ displayName(focus) }}</h2>
    <UnfoldTransition class="-mx-4" :is-shown="hasTrack">
      <TreeRankTrack :steps="steps" @go="emit('go', $event)" />
    </UnfoldTransition>
    <SearchInput
      v-model="groupQuery"
      strip
      :placeholder="opening ? `Search ${noun}` : `Search ${children.length} ${noun}`"
      :aria-label="`Search ${noun}`"
    >
      <template #trailing>
        <TreeMetricMenu />
        <SortMenu v-model="sort" :label="`Sort ${noun}`" :fields="sortFields" />
      </template>
    </SearchInput>
    <p class="sr-only" aria-live="polite">{{ summary }}</p>
    <ListSection v-if="groupQuery" :title="summary" class="mt-2" />
    <TreeRowsSkeleton v-if="opening" role="status" :aria-label="`Loading the groups in ${displayName(opening)}`" />
    <ol v-else class="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <!-- The photo button can't sit inside the row's button, so it lies over a spacer of the same size. -->
      <li v-for="child in visibleChildren" :key="child.key" :ref="watchRow" :data-key="child.key" class="relative">
        <button
          type="button"
          class="row"
          :class="{ picked: selectedKey === child.key, lit: hoverKey === child.key }"
          :aria-current="selectedKey === child.key ? 'true' : undefined"
          @click="emit('pick', child)"
          @pointerenter="emit('hover', child.key)"
          @pointerleave="emit('hover', null)"
          @focus="onKeyboardFocus($event, child)"
          @blur="emit('hover', null)"
        >
          <span v-if="images.get(child.key)" class="size-10 shrink-0" aria-hidden="true" />
          <SpeciesThumb v-else :image="undefined" :pending="isPending(child.key)" :name="child.name" class="size-10" />
          <span class="min-w-0 flex-1 leading-tight">
            <span class="line-clamp-2">{{ displayName(child) }}</span>
            <span v-if="child.common" class="sci-name mt-0.5 block truncate text-sm text-subtle">{{ child.name }}</span>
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
          :name="displayName(child)"
          :taxon="{ key: child.key, rank: RANK_BY_CODE[child.rank as keyof typeof RANK_BY_CODE] }"
          class="absolute top-1/2 left-4 size-10 -translate-y-1/2"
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

<style scoped>
/* Edge to edge, its photo in line with the docked bar's. */
.row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.375rem 0.75rem 0.375rem 1rem;
  outline-offset: -2px;
  text-align: left;
}

.row:hover,
.row.lit {
  background: var(--surface-2);
}

.row.picked {
  background: var(--accent-soft);
  box-shadow: inset 3px 0 0 var(--accent);
}
</style>
