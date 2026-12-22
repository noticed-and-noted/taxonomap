/**
 * A group's sub-groups as the charts and lists size them: one total per group, each sub-group's share of it, and,
 * for the charts, the biggest few with the rest counted together.
 */
import { sortedByName, type ListSort } from '~/lib/list-sort';

import { displayName, type TreeNode } from './model';

export type TreeMetric = 'records' | 'species';
/** How the desktop's chart draws the groups; phones always have Blocks. */
export type TreeLayout = 'blocks' | 'sunburst';
export type GroupSortField = TreeMetric | 'name';

/** The biggest sub-groups to draw, and the ones too small to draw on their own. */
export interface FoldedGroups {
  shown: TreeNode[];
  rest: TreeNode[];
}

const sumOf = (nodes: readonly TreeNode[], metric: TreeMetric) =>
  nodes.reduce((total, node) => total + node[metric], 0);

/**
 * The total a group's sub-groups are shares of: its own count, so every screen gives the same one. The sub-groups can
 * come to more, as the baked and live counts are from different days; then it is theirs.
 */
export function groupTotal(node: TreeNode, metric: TreeMetric): number {
  return Math.max(node[metric], sumOf(node.children ?? [], metric));
}

/** A group's share of its parent, 0 to 1. */
export function shareOfParent(node: TreeNode, metric: TreeMetric): number {
  const total = node.parent ? groupTotal(node.parent, metric) : 0;
  return total ? node[metric] / total : 0;
}

/** What several groups come to together, as a share of `total`. */
export function shareTogether(groups: readonly TreeNode[], metric: TreeMetric, total: number): number {
  return total ? sumOf(groups, metric) / total : 0;
}

/**
 * Splits a group's sub-groups into the biggest ones to draw and the rest.
 * @param limit The most to draw.
 * @param minShare The smallest share of the group worth drawing; when none reaches it, the biggest are drawn anyway.
 */
export function foldGroups(node: TreeNode, metric: TreeMetric, limit: number, minShare: number): FoldedGroups {
  const biggestFirst = [...(node.children ?? [])].sort((left, right) => right[metric] - left[metric]);
  const total = groupTotal(node, metric);
  const bigEnoughCount = biggestFirst.filter((child) => child[metric] >= total * minShare).length;
  const shownCount = Math.min(limit, bigEnoughCount || limit);

  const rest = biggestFirst.slice(shownCount);
  // One group left over is better named than counted.
  const isRestAlone = rest.length === 1 && shownCount < limit;
  return isRestAlone ? { shown: biggestFirst, rest: [] } : { shown: biggestFirst.slice(0, shownCount), rest };
}

/** The groups in the order a list's sort asks for; the originals are left as they are. */
export function sortGroups(groups: readonly TreeNode[], sort: ListSort<GroupSortField>): TreeNode[] {
  const { field, isDescending } = sort;
  if (field === 'name') return sortedByName(groups, displayName, isDescending);
  const direction = isDescending ? -1 : 1;
  return [...groups].sort((left, right) => direction * (left[field] - right[field]));
}
