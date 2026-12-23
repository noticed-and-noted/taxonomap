/** The richness maps' list of groups with their names, loaded once, and how a link names a group. */
import { loadSnapshot } from '~/lib/data/load';
import { loadGroups, type GroupIndex, type GroupTable } from './groupMaps';
import { englishNames, type EnglishNames } from './groupSearch';

/** The group that holds every other. */
export const ALL_LIFE = 0;

/** Everything the page needs to find, name and draw a group. */
export interface GroupCatalogue {
  index: GroupIndex;
  table: GroupTable;
  names: EnglishNames;
}

let loading: Promise<GroupCatalogue> | undefined;

async function readCatalogue(): Promise<GroupCatalogue> {
  const [groups, tree] = await Promise.all([loadGroups(), loadSnapshot('tree')]);
  return { ...groups, names: englishNames(tree) };
}

/**
 * Loads the catalogue, or gives the one already loaded.
 * @throws Error when it can't be loaded; the next call tries again.
 */
export function loadCatalogue(): Promise<GroupCatalogue> {
  loading ??= readCatalogue().catch((failure: unknown) => {
    loading = undefined;
    throw failure;
  });
  return loading;
}

/**
 * How a link names a group: "Aves.class.Chordata", its name, rank and the group around it, which no two share. Its
 * place in the table won't do, as that moves with each bake.
 * @returns Null for all life.
 */
export function groupRef({ names, ranks, rankOf, parents }: GroupTable, group: number): string | null {
  if (group === ALL_LIFE) return null;
  return [names[group], ranks[rankOf[group]!], names[parents[group]!]].join('.');
}

/** The group a link names; all life when it names none, or one the maps no longer hold. */
export function groupOf(table: GroupTable, reference: string | null): number {
  if (reference === null) return ALL_LIFE;
  const [name] = reference.split('.');
  const group = table.names.findIndex((candidate, index) => candidate === name && groupRef(table, index) === reference);
  return Math.max(group, ALL_LIFE);
}
