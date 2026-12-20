/**
 * The Tree panel's stats strip: a group's records and share of its parent, its species and what they fall into,
 * and its biggest sub-group by the chosen metric.
 */
import { compact, full, percent } from '~/lib/format';
import type { TreeRank } from '~/lib/data/types';
import type { TreeNode } from '~/lib/tree/model';
import { countLine, singularOf } from '~/lib/tree/ranks';

export interface TreeStatCell {
  label: string;
  /** More of the name, dropped when the strip folds ("Biggest" + " kingdom"). */
  labelMore?: string;
  value: string;
  detail?: string;
}

const nameOf = (node: TreeNode) => node.common ?? node.name;

function recordsCell(node: TreeNode): TreeStatCell {
  const parent = node.parent;
  const cell = { label: 'Records', value: compact(node.records) };
  if (!parent?.records) return cell;
  return { ...cell, detail: `${percent(node.records / parent.records)} of ${nameOf(parent)}` };
}

function speciesCell(node: TreeNode): TreeStatCell {
  const cell = { label: 'Species', value: full(node.species) };
  return node.children?.length ? { ...cell, detail: `in ${countLine(node.children)}` } : cell;
}

function biggestCell(node: TreeNode, metric: 'records' | 'species'): TreeStatCell {
  const children = node.children ?? [];
  const total = children.reduce((sum, child) => sum + child[metric], 0);
  const biggest = children.reduce<TreeNode | undefined>(
    (leader, child) => (!leader || child[metric] > leader[metric] ? child : leader),
    undefined,
  );
  if (!biggest || !total) return { label: 'Biggest group', value: 'None listed' };
  return {
    label: 'Biggest',
    labelMore: ` ${singularOf(biggest.rank as TreeRank)}`,
    value: nameOf(biggest),
    detail: `${percent(biggest[metric] / total)} of ${metric}`,
  };
}

/**
 * The strip's three cells for a group.
 * @param metric what the tree is sized by, which picks the biggest sub-group.
 */
export function treeStats(node: TreeNode, metric: 'records' | 'species'): TreeStatCell[] {
  return [recordsCell(node), speciesCell(node), biggestCell(node, metric)];
}
