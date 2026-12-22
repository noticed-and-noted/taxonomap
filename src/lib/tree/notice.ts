/** What the tree says when it opens on a group other than the one asked for. */
import { CODE_BY_RANK } from '~/lib/data/ranks';
import { capitalise } from '~/lib/format';
import type { NameUsage } from '~/lib/gbif';

import { displayName, type TreeNode } from './model';

/** "a subspecies", "an infraorder". */
const withArticle = (noun: string) => `${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`;

/**
 * Why a search or link landed on `shown`: the taxon's rank has no level in the tree, or the tree leaves the taxon out.
 * @param wanted The taxon asked for; undefined when GBIF could not say what it is.
 */
export function shownWithinNotice(wanted: NameUsage | undefined, shown: TreeNode): string {
  const place = displayName(shown);
  if (!wanted) return `The tree doesn’t list that group, so it’s shown within ${place}.`;
  const name = capitalise(wanted.vernacularName ?? wanted.canonicalName ?? wanted.scientificName);
  if (CODE_BY_RANK[wanted.rank]) return `The tree doesn’t list ${name}, so it’s shown within ${place}.`;
  const rank = withArticle(wanted.rank.toLowerCase().replaceAll('_', ' '));
  return `${name} is ${rank}, so it’s shown within ${place}.`;
}
