/** The GBIF taxa a richness map's group stands for, so that its records can be asked for. */
import { suggestSpecies, type SuggestResult } from '~/lib/gbif';
import type { GroupTable } from './groupMaps';

const KINGDOM = 'kingdom';
/** Plenty, as only names that start with the group's own come back. */
const MOST_MATCHES = 20;

/**
 * Groups the maps' snapshot has and GBIF's search files under other names. A unit test keeps the reptiles in step with
 * the What filter's.
 */
export const FILED_ELSEWHERE: Readonly<Record<string, readonly number[]>> = {
  // Squamata, Testudines and Crocodylia: Reptilia itself has no records.
  Reptilia: [11592253, 11418114, 11493978],
  // Actinopterygii: nearly all ray-finned fishes are teleosts.
  Teleostei: [204],
};

/** The name of the kingdom a group is in, or its own when it is one. */
function kingdomOf({ names, ranks, rankOf, parents }: GroupTable, group: number): string | undefined {
  let current = group;
  while (current > 0 && ranks[rankOf[current]!] !== KINGDOM) current = parents[current]!;
  return current > 0 ? names[current] : undefined;
}

/**
 * Finds a group's taxa by its name and kingdom, as the maps don't hold GBIF's keys and a bird can share its genus's
 * name with a plant.
 * @returns None for all life, which needs no filter, and null when GBIF has no such taxon.
 */
export async function taxonKeysOf(
  table: GroupTable,
  group: number,
  signal: AbortSignal,
): Promise<readonly number[] | null> {
  if (group === 0) return [];
  const name = table.names[group]!;
  const elsewhere = FILED_ELSEWHERE[name];
  if (elsewhere) return elsewhere;

  const rank = table.ranks[table.rankOf[group]!]!.toUpperCase();
  const kingdom = kingdomOf(table, group);
  const isSame = (match: SuggestResult) => match.canonicalName === name && match.kingdom === kingdom;
  const matches = (await suggestSpecies(name, { limit: MOST_MATCHES }, signal)).filter(isSame);
  // GBIF ranks some groups differently, as it does Squamata, so another rank will do.
  const best = matches.find((match) => match.rank === rank) ?? matches[0];
  return best ? [best.key] : null;
}
