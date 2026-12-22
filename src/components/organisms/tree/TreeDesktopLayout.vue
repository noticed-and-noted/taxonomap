<script setup lang="ts">
/**
 * The Tree of Life on desktop: the path over the chart, which takes all the window can give it, and the picked group's
 * details in a panel at the right. TreeExplorer owns the state.
 */
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';

import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import type { StatCell } from '~/components/molecules/StatsStrip.vue';
import TreeBlocks from '~/components/organisms/tree/TreeBlocks.vue';
import TreeChart from '~/components/organisms/tree/TreeChart.vue';
import TreeDetails from '~/components/organisms/tree/TreeDetails.vue';
import TreeNodeDetails from '~/components/organisms/tree/TreeNodeDetails.vue';
import TreePanelSkeleton from '~/components/organisms/tree/TreePanelSkeleton.vue';
import TreePathBar from '~/components/organisms/tree/TreePathBar.vue';
import TreeSkeleton from '~/components/organisms/tree/TreeSkeleton.vue';
import type { UsableImage } from '~/lib/gbif';
import type { TreeLayout, TreeMetric } from '~/lib/tree/groups';
import type { TreeNode } from '~/lib/tree/model';

const props = defineProps<{
  /** All of the tree loaded so far, which the sunburst zooms over; null while it loads. */
  root: TreeNode | null;
  /** The group the tree is open on; null while the tree is loading or finding one. */
  focus: TreeNode | null;
  /** The picked group: the open one, or one with nothing inside it. */
  detail: TreeNode | null;
  children: readonly TreeNode[];
  statCells: readonly StatCell[];
  /** Why the tree opened on another group than the one asked for. */
  notice: string | null;
  photo: UsableImage | null;
  isPhotoPending: boolean;
  /** Bumped whenever the (non-reactive) tree is mutated. */
  version: number;
  metric: TreeMetric;
  layout: TreeLayout;
  selectedKey: number | null;
  loadingKey: number | null;
}>();
const emit = defineEmits<{ pick: [node: TreeNode]; go: [node: TreeNode]; up: [] }>();

/** What Esc closes before it goes up a level: a dialog, a popover, or an open menu or search. */
const OPEN_LAYER = 'dialog[open], :popover-open, [aria-expanded="true"]';

const panel = useTemplateRef<HTMLElement>('panel');
/** The group under the pointer, in the chart or the list; each lights it in the other. */
const hoverKey = ref<number | null>(null);

// A hovered group from the last level would light nothing, or the wrong thing, in the next.
watch(
  () => props.focus,
  () => (hoverKey.value = null),
);

/** The groups too small to draw are in the list: scrolls to the first. */
function showInList(groups: readonly TreeNode[]) {
  panel.value?.querySelector(`li[data-key="${groups[0]?.key}"]`)?.scrollIntoView({ block: 'start' });
}

/** Esc goes up a level, as the path bar says, unless it is closing something or clearing a search. */
function upOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.target instanceof HTMLInputElement) return;
  if (document.querySelector(OPEN_LAYER)) return;
  emit('up');
}

// On the window, as opening a group takes away the block or row that had focus. Captured, to see what is open before
// that layer's own handler closes it.
onMounted(() => window.addEventListener('keydown', upOnEscape, { capture: true }));
onBeforeUnmount(() => window.removeEventListener('keydown', upOnEscape, { capture: true }));
</script>

<template>
  <div class="tree-desktop">
    <template v-if="!root || !focus || !detail">
      <div class="flex min-h-0 flex-col" role="status" aria-label="Loading the tree">
        <div class="flex h-11 shrink-0 items-center"><SkeletonBlock width="11rem" height="1.25rem" /></div>
        <div class="relative min-h-0 flex-1"><TreeSkeleton :layout="layout" /></div>
      </div>
      <TreePanelSkeleton />
    </template>

    <template v-else>
      <div class="flex min-h-0 min-w-0 flex-col">
        <TreePathBar has-key-hint :focus="focus" @go="emit('go', $event)" @up="emit('up')" />
        <div class="relative min-h-0 flex-1">
          <TreeChart
            v-if="layout === 'sunburst'"
            :root="root"
            :focus="focus"
            :version="version"
            :metric="metric"
            :selected-key="selectedKey"
            :loading-key="loadingKey"
            :hover-key="hoverKey"
            @pick="emit('pick', $event)"
            @up="emit('up')"
            @hover="hoverKey = $event"
          />
          <TreeBlocks
            v-else
            is-desktop
            :focus="focus"
            :version="version"
            :metric="metric"
            :selected-key="selectedKey"
            :loading-key="loadingKey"
            :hover-key="hoverKey"
            @pick="emit('pick', $event)"
            @rest="showInList"
            @hover="hoverKey = $event"
          />
          <slot name="chart-note" />
        </div>
      </div>

      <aside
        ref="panel"
        class="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border-strong bg-surface shadow-panel"
        aria-label="Details"
      >
        <TreeNodeDetails :node="detail" :photo="photo" :is-photo-pending="isPhotoPending" />
        <TreeDetails
          is-full
          :focus="focus"
          :detail="detail"
          :children="children"
          :stat-cells="statCells"
          :notice="notice"
          :metric="metric"
          :selected-key="selectedKey"
          :loading-key="loadingKey"
          :hover-key="hoverKey"
          @pick="emit('pick', $event)"
          @go="emit('go', $event)"
          @hover="hoverKey = $event"
        />
      </aside>
    </template>
  </div>
</template>

<style scoped>
.tree-desktop {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(23.5rem, 28vw, 27.5rem);
  /* One row the window's height, so the panel's list scrolls rather than the page. */
  grid-template-rows: minmax(0, 1fr);
  gap: 1rem;
  height: 100%;
  padding: 0.5rem var(--column-pad) var(--column-pad);
}
</style>
