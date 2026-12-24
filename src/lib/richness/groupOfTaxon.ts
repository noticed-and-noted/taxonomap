/** Finding the richness map of a GBIF taxon. */
import { getSpecies, type NameHit, type NameUsage } from '~/lib/gbif';
import { isGroupRank } from '~/lib/openings';
import { ALL_LIFE, groupRef, loadCatalogue } from './catalogue';
import type { GroupTable } from './groupMaps';

/** The names of the groups around one, the smallest first, without all life. */
function namesAround({ names, parents }: GroupTable, group: number): string[] {
  const around: string[] = [];
  for (let outer = parents[group]!; outer > ALL_LIFE; outer = parents[outer]!) around.push(names[outer]!);
  return around;
}

/** How many of the groups around one GBIF also puts the taxon in; undefined when they are in different kingdoms. */
function agreement(table: GroupTable, group: number, usage: NameUsage): number | undefined {
  const around = namesAround(table, group);
  const kingdom = around.at(-1) ?? table.names[group];
  if (kingdom !== usage.kingdom) return undefined;
  const { phylum, class: className, order, family } = usage;
  const lineage = [usage.kingdom, phylum, className, order, family];
  return around.filter((name) => lineage.includes(name)).length;
}

/**
 * The group that maps a taxon, as `groupRef` names it, or null when no map holds it. The maps go by name, which an
 * animal and a plant can share, so GBIF's classification of the taxon picks the right one. A rank may differ: the
 * maps come from GBIF's snapshot, which ranks some groups otherwise.
 * @throws When the list of groups or GBIF can't be read.
 */
export async function richnessGroupOf(
  { key, scientificName, rank }: Pick<NameHit, 'key' | 'scientificName' | 'rank'>,
  signal?: AbortSignal,
): Promise<string | null> {
  if (!isGroupRank(rank)) return null;
  const { table } = await loadCatalogue();
  const namesakes = table.names.flatMap((name, group) => (name === scientificName && group !== ALL_LIFE ? group : []));
  if (!namesakes.length) return null;
  const usage = await getSpecies(key, signal);
  const [best] = namesakes
    .map((group) => ({ group, agreed: agreement(table, group, usage) }))
    .filter((match): match is { group: number; agreed: number } => match.agreed !== undefined)
    .sort((left, right) => right.agreed - left.agreed);
  return best ? groupRef(table, best.group) : null;
}
