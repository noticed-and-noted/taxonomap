/**
 * The Tree panel's stats strip: a group's records and share of its parent, its species and what they fall into,
 * and its biggest sub-group by the chosen metric; for a species, its records and its place in its genus.
 */
import { compact, full, percent } from '~/lib/format';
import type { TreeRank } from '~/lib/data/types';
import { groupTotal, shareOfParent, type TreeMetric } from '~/lib/tree/groups';
import { displayName, isExpandable, NEXT_RANK, type TreeNode } from '~/lib/tree/model';
import { countLine, singularOf } from '~/lib/tree/ranks';

export interface TreeStatCell {
  label: string;
  /** More of the name, dropped when the strip folds ("Biggest" + " kingdom"). */
  labelMore?: string;
  /** Null while it loads. */
  value: string | null;
  detail?: string;
}

const ordinalRule = new Intl.PluralRules('en', { type: 'ordinal' });
const ORDINAL_SUFFIXES: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' };

/** "1st", "22nd", "113th". */
const ordinal = (position: number) => `${full(position)}${ORDINAL_SUFFIXES[ordinalRule.select(position)] ?? 'th'}`;

function recordsCell(node: TreeNode): TreeStatCell {
  const cell = { label: 'Records', value: compact(node.records) };
  if (!node.parent?.records) return cell;
  return { ...cell, detail: `${percent(shareOfParent(node, 'records'))} of ${displayName(node.parent)}` };
}

function speciesCell(node: TreeNode): TreeStatCell {
  const cell = { label: 'Species', value: full(node.species) };
  return node.children?.length ? { ...cell, detail: `in ${countLine(node.children)}` } : cell;
}

/** Where a species comes among its siblings by records. */
function placeCell(node: TreeNode): TreeStatCell {
  const siblings = node.parent?.children ?? [node];
  const position = siblings.filter((sibling) => sibling.records > node.records).length + 1;
  const parentRank = node.parent ? singularOf(node.parent.rank as TreeRank) : 'genus';
  return { label: `Rank in ${parentRank}`, value: ordinal(position), detail: `of ${countLine(siblings)}` };
}

function biggestCell(node: TreeNode, metric: TreeMetric, isLoading: boolean): TreeStatCell {
  const nextRank = NEXT_RANK[node.rank];
  if (!node.loaded && nextRank) {
    return { label: 'Biggest', labelMore: ` ${singularOf(nextRank)}`, value: isLoading ? null : 'Not loaded' };
  }
  const biggest = node.children?.reduce<TreeNode | undefined>(
    (leader, child) => (!leader || child[metric] > leader[metric] ? child : leader),
    undefined,
  );
  if (!biggest?.[metric]) return { label: 'Biggest group', value: 'None listed' };
  return {
    label: 'Biggest',
    labelMore: ` ${singularOf(biggest.rank as TreeRank)}`,
    value: displayName(biggest),
    detail: `${percent(biggest[metric] / groupTotal(node, metric))} of ${metric}`,
  };
}

/**
 * The strip's cells: three for a group, two for a species.
 * @param metric what the tree is sized by, which picks the biggest sub-group.
 * @param isLoading whether the group's sub-groups are on their way.
 */
export function treeStats(node: TreeNode, metric: TreeMetric, isLoading = false): TreeStatCell[] {
  if (!isExpandable(node)) return [recordsCell(node), placeCell(node)];
  return [recordsCell(node), speciesCell(node), biggestCell(node, metric, isLoading)];
}
