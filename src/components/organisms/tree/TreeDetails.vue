<script setup lang="ts">
/**
 * The picked group's details, in the desktop's panel or the phone's sheet or side panel: its links, why the tree opened
 * here (when it is not the group asked for), its figures and rank track where there is room for them, then the list.
 */
import UiIcon from '~/components/atoms/UiIcon.vue';
import UnfoldTransition from '~/components/atoms/UnfoldTransition.vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import TreeChildList from '~/components/organisms/tree/TreeChildList.vue';
import TreeNodeLinks from '~/components/organisms/tree/TreeNodeLinks.vue';
import type { TreeMetric } from '~/lib/tree/groups';
import type { TreeNode } from '~/lib/tree/model';

withDefaults(
  defineProps<{
    focus: TreeNode;
    detail: TreeNode;
    children: readonly TreeNode[];
    statCells: readonly StatCell[];
    notice: string | null;
    metric: TreeMetric;
    selectedKey: number | null;
    loadingKey: number | null;
    /** There is room for it all: the desktop's panel, or the sheet open all the way. */
    isFull?: boolean;
    /** The group under the pointer, here or in the chart. */
    hoverKey?: number | null;
  }>(),
  { isFull: false, hoverKey: null },
);
const emit = defineEmits<{ pick: [node: TreeNode]; go: [node: TreeNode]; hover: [key: number | null] }>();
</script>

<template>
  <TreeNodeLinks :node="detail" />
  <p
    v-if="notice"
    class="flex shrink-0 gap-2.5 border-b border-border bg-surface-2 px-4 py-2.5 text-[0.8125rem] leading-snug"
    role="status"
  >
    <UiIcon name="info" size="1.125rem" class="text-subtle" />
    {{ notice }}
  </p>
  <!-- These and the rank track unfold in step with the sheet's own height (TreePhoneSheet). -->
  <UnfoldTransition :is-shown="isFull"><StatsStrip :cells="statCells" /></UnfoldTransition>
  <TreeChildList
    :has-track="isFull"
    :focus="focus"
    :children="children"
    :metric="metric"
    :selected-key="selectedKey"
    :loading-key="loadingKey"
    :hover-key="hoverKey"
    @pick="emit('pick', $event)"
    @go="emit('go', $event)"
    @hover="emit('hover', $event)"
  />
</template>
