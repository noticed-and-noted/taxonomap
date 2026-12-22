<script setup lang="ts">
/**
 * The Tree of Life on a phone. Upright: the path, the chart, and the picked group's sheet along the foot. On its side:
 * the path and chart at the left, and the same details as a panel at the right that stays open. TreeExplorer owns the
 * state; `isLandscape` picks the frame.
 */
import { useStore } from '@nanostores/vue';
import { computed, useTemplateRef } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import type { StatCell } from '~/components/molecules/StatsStrip.vue';
import TreeBackLink from '~/components/organisms/tree/TreeBackLink.vue';
import TreeBlocks from '~/components/organisms/tree/TreeBlocks.vue';
import TreeDetails from '~/components/organisms/tree/TreeDetails.vue';
import TreePathBar from '~/components/organisms/tree/TreePathBar.vue';
import TreePhoneBar from '~/components/organisms/tree/TreePhoneBar.vue';
import TreePhoneSheet, { SHEET_HALF_SHARE } from '~/components/organisms/tree/TreePhoneSheet.vue';
import TreePhoneSkeleton from '~/components/organisms/tree/TreePhoneSkeleton.vue';
import type { UsableImage } from '~/lib/gbif';
import type { TreeMetric } from '~/lib/tree/groups';
import { displayName, type TreeNode } from '~/lib/tree/model';
import { $treeSheetSnap, TREE_SHEET } from '~/stores/tree';

const props = defineProps<{
  isLandscape: boolean;
  /** The group the tree is open on; null while the tree is loading or finding one. */
  focus: TreeNode | null;
  /** The picked group, which the bar names: the open one, or one with nothing inside it. */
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
  selectedKey: number | null;
  loadingKey: number | null;
}>();
const emit = defineEmits<{ pick: [node: TreeNode]; go: [node: TreeNode]; up: [] }>();

const page = useTemplateRef<HTMLElement>('page');
const sheetSnap = useStore($treeSheetSnap);
/** What the sheet and the side panel both show; read only once the tree has a group open. */
const detailsProps = computed(() => ({
  focus: props.focus!,
  detail: props.detail!,
  children: props.children,
  statCells: props.statCells,
  notice: props.notice,
  metric: props.metric,
  selectedKey: props.selectedKey,
  loadingKey: props.loadingKey,
}));

/** The groups too small to draw are in the list: opens it (all the way, if it was open) and scrolls to the first. */
function showInList(groups: readonly TreeNode[]) {
  if (!props.isLandscape) {
    $treeSheetSnap.set(sheetSnap.value === TREE_SHEET.closed ? TREE_SHEET.half : TREE_SHEET.full);
  }
  page.value?.querySelector(`li[data-key="${groups[0]?.key}"]`)?.scrollIntoView({ block: 'start' });
}
</script>

<template>
  <div
    ref="page"
    class="tree-phone"
    :class="{ landscape: isLandscape, raised: !isLandscape && sheetSnap !== TREE_SHEET.closed }"
  >
    <TreePhoneSkeleton v-if="!focus || !detail" :is-landscape="isLandscape" />

    <template v-else>
      <TreePathBar :focus="focus" @go="emit('go', $event)" @up="emit('up')" />

      <div class="relative min-h-0 flex-1">
        <TreeBlocks
          :focus="focus"
          :version="version"
          :metric="metric"
          :selected-key="selectedKey"
          :loading-key="loadingKey"
          @pick="emit('pick', $event)"
          @rest="showInList"
        />
        <slot name="chart-note" />
      </div>

      <section v-if="isLandscape" class="side-panel" aria-label="Details">
        <TreeDetails v-bind="detailsProps" @pick="emit('pick', $event)" @go="emit('go', $event)" />
        <div class="side-bar">
          <TreeBackLink is-docked />
          <TreePhoneBar :node="detail" :photo="photo" :is-photo-pending="isPhotoPending" is-docked />
          <button
            v-if="focus.parent"
            type="button"
            class="grid size-11 shrink-0 place-items-center rounded-md text-subtle"
            :aria-label="`Up to ${displayName(focus.parent)}`"
            @click="emit('up')"
          >
            <UiIcon name="chevron-left" size="1.125rem" />
          </button>
        </div>
      </section>

      <TreePhoneSheet v-else>
        <TreeDetails
          v-bind="detailsProps"
          :is-full="sheetSnap === TREE_SHEET.full"
          @pick="emit('pick', $event)"
          @go="emit('go', $event)"
        />
        <template #bar="{ isDocked }">
          <TreePhoneBar :node="detail" :photo="photo" :is-photo-pending="isPhotoPending" :is-docked="isDocked" />
        </template>
      </TreePhoneSheet>
    </template>
  </div>
</template>

<style scoped>
.tree-phone {
  --tree-bar: calc(3.75rem + env(safe-area-inset-bottom));
  /* What stands beside TreeBackLink moves over by this. */
  --back-room: 0px;

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  height: 100%;
  /* The chart ends above the floating bar (TreePhoneSheet's), or above the half-height sheet while it is raised: the
     full one covers the chart, which keeps its half-height size underneath. */
  padding: 0.25rem 0.75rem calc(4.25rem + max(0.75rem, env(safe-area-inset-bottom)));
}

.tree-phone.raised {
  padding-bottom: calc(v-bind(SHEET_HALF_SHARE) * (100dvh - var(--header-offset)) + 0.75rem);
}

/* The installed app, where TreeBackLink shows: its width and a gap. */
@media (display-mode: standalone) {
  .tree-phone {
    --back-room: 4rem;
  }
}

/* Clear of the camera's cut-out at the left; the panel clears it at the right. */
.tree-phone.landscape {
  padding: 0.25rem calc(var(--phone-panel-width) + 0.75rem) max(0.75rem, env(safe-area-inset-bottom))
    max(0.75rem, env(safe-area-inset-left));
}

.side-panel {
  position: fixed;
  inset: 0 0 0 auto;
  z-index: 20;
  display: flex;
  flex-direction: column;
  width: var(--phone-panel-width);
  padding-right: env(safe-area-inset-right);
  border-left: 1px solid var(--border);
  background: var(--surface);
  /* Holds the sort menu's layer, which is fixed. */
  contain: layout;
}

.side-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.75rem;
  height: var(--tree-bar);
  padding: 0 0.25rem env(safe-area-inset-bottom) max(1rem, var(--back-room));
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}
</style>
