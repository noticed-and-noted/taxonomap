/**
 * What the tree's sidebar says about ranks: which rank the listed groups are, how far down
 * the tree that is, and how many of each it lists.
 */
import type { TreeRank } from '~/lib/data/types';
import { capitalise } from '~/lib/format';

import { NEXT_RANK, pathTo, type TreeNode } from './model';

/** GBIF's main ranks, top down. */
export const RANK_ORDER: readonly TreeRank[] = ['K', 'P', 'C', 'O', 'F', 'G', 'S'];

const SINGULAR: Record<TreeRank, string> = {
  K: 'kingdom',
  P: 'phylum',
  C: 'class',
  O: 'order',
  F: 'family',
  G: 'genus',
  S: 'species',
};

const PLURAL: Record<TreeRank, string> = {
  K: 'kingdoms',
  P: 'phyla',
  C: 'classes',
  O: 'orders',
  F: 'families',
  G: 'genera',
  S: 'species',
};

/** One rank on the sidebar's track: the rank listed now, one above it to go back to, or one out of reach. */
export interface RankStep {
  rank: TreeRank;
  label: string;
  state: 'passed' | 'current' | 'disabled';
  /** For a passed rank: the group whose children are of that rank, to go back to. */
  lister?: TreeNode;
}

/** The ranks of a group's children, or of the rank coming next while they are still loading. */
export function listedRanks(parent: TreeNode): Set<TreeRank> {
  const children = parent.children ?? [];
  if (children.length) return new Set(children.map((child) => child.rank as TreeRank));
  const nextRank = NEXT_RANK[parent.rank];
  return new Set(nextRank ? [nextRank] : []);
}

/**
 * The track of ranks for the list under `parent`. A rank is current when the list holds it,
 * passed when it sits above those and some group on the path lists it, and disabled otherwise
 * (deeper ranks, and any rank the path skipped).
 */
export function rankSteps(parent: TreeNode): RankStep[] {
  const listed = listedRanks(parent);
  const firstListed = RANK_ORDER.findIndex((rank) => listed.has(rank));
  const listerOf = new Map<TreeRank, TreeNode>();
  for (const node of pathTo(parent)) {
    for (const child of node.children ?? []) listerOf.set(child.rank as TreeRank, node);
  }

  return RANK_ORDER.map((rank, index) => {
    const label = capitalise(SINGULAR[rank]);
    if (listed.has(rank)) return { rank, label, state: 'current' };
    const lister = listerOf.get(rank);
    if (lister && index < firstListed) return { rank, label, state: 'passed', lister };
    return { rank, label, state: 'disabled' };
  });
}

/** "12 classes", "1 family". */
export function countOfRank(count: number, rank: TreeRank): string {
  return `${count} ${count === 1 ? SINGULAR[rank] : PLURAL[rank]}`;
}

/** "family". */
export function singularOf(rank: TreeRank): string {
  return SINGULAR[rank];
}

/** "families". */
export function pluralOf(rank: TreeRank): string {
  return PLURAL[rank];
}

/** The plural noun for what a list holds: its one rank's, or "groups" for a list of mixed ranks. */
export function listNoun(groups: readonly TreeNode[]): string {
  const ranks = new Set(groups.map((group) => group.rank as TreeRank));
  const [onlyRank] = ranks;
  return ranks.size === 1 && onlyRank ? PLURAL[onlyRank] : 'groups';
}

/**
 * How many groups a list shows, by rank: "12 classes", "46 orders, 16 classes", or while
 * filtered "3 of 42 orders".
 * @param shownCount how many match the filter; omit when there is none.
 */
export function countLine(groups: readonly TreeNode[], shownCount?: number): string {
  const tally = new Map<TreeRank, number>();
  for (const group of groups) {
    const rank = group.rank as TreeRank;
    tally.set(rank, (tally.get(rank) ?? 0) + 1);
  }

  if (shownCount !== undefined) {
    const [onlyRank] = tally.keys();
    const whole = tally.size === 1 && onlyRank ? countOfRank(groups.length, onlyRank) : `${groups.length} groups`;
    return `${shownCount} of ${whole}`;
  }
  const ranksByCount = [...tally].sort(([, left], [, right]) => right - left);
  return ranksByCount.map(([rank, count]) => countOfRank(count, rank)).join(', ');
}

/** "141 smaller families", "1 smaller genus": the groups a chart is too small to draw. */
export function smallerGroups(groups: readonly TreeNode[]): string {
  const noun = groups.length === 1 && groups[0] ? SINGULAR[groups[0].rank as TreeRank] : listNoun(groups);
  return `${groups.length} smaller ${noun}`;
}
