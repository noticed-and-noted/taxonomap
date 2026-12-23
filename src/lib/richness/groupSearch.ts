/** Finding a species group by its scientific or English name. */
import { RANK_BY_CODE } from '~/lib/data/ranks';
import type { TreeSnapshot } from '~/lib/data/types';
import { capitalise } from '~/lib/format';
import type { GroupTable } from './groupMaps';

/** A group as the page shows it. */
export interface GroupName {
  /** Its place in the table. */
  group: number;
  /** The English name, or the scientific one without it. */
  title: string;
  /** Its scientific name and rank, as "Aves, class". */
  detail: string;
  species: number;
}

/** English names by rank and scientific name, as "CLASS Aves". */
export type EnglishNames = ReadonlyMap<string, string>;

/** Offered before anything is typed, as "CLASS Aves". */
const FAMILIAR = [
  ['LIFE', 'Life', 'All life'],
  ['CLASS', 'Aves', 'Birds'],
  ['CLASS', 'Mammalia', 'Mammals'],
  ['CLASS', 'Amphibia', 'Amphibians'],
  ['CLASS', 'Squamata', 'Lizards and snakes'],
  ['CLASS', 'Actinopterygii', 'Ray-finned fishes'],
  ['CLASS', 'Insecta', 'Insects'],
  ['ORDER', 'Lepidoptera', 'Butterflies and moths'],
  ['ORDER', 'Coleoptera', 'Beetles'],
  ['CLASS', 'Arachnida', 'Arachnids'],
  ['PHYLUM', 'Mollusca', 'Molluscs'],
  ['KINGDOM', 'Plantae', 'Plants'],
  ['KINGDOM', 'Fungi', 'Fungi'],
] as const;

const MOST_RESULTS = 8;

const keyOf = (rank: string, name: string) => `${rank.toUpperCase()} ${name}`;

/**
 * English names from the baked Tree of Life, which goes down to orders, and for the familiar groups.
 * @param tree Null when the build has none.
 */
export function englishNames(tree: TreeSnapshot | null): EnglishNames {
  const names = (tree?.nodes ?? []).flatMap(({ n: name, r: code, c: common }): [string, string][] =>
    common ? [[keyOf(RANK_BY_CODE[code], name), capitalise(common)]] : [],
  );
  return new Map([...names, ...FAMILIAR.map(([rank, name, common]): [string, string] => [keyOf(rank, name), common])]);
}

const rankOf = ({ ranks, rankOf: codes }: GroupTable, group: number) => ranks[codes[group]!]!;

/** How the page names a group. */
export function nameOf(table: GroupTable, names: EnglishNames, group: number): GroupName {
  const name = table.names[group]!;
  const rank = rankOf(table, group);
  const title = names.get(keyOf(rank, name)) ?? name;
  return { group, title, detail: rank === 'life' ? '' : `${name}, ${rank}`, species: table.species[group]! };
}

/** The familiar groups the table has. */
function familiarGroups(table: GroupTable): number[] {
  return FAMILIAR.flatMap(([rank, wanted]) => {
    const isWanted = (name: string, group: number) => name === wanted && rankOf(table, group).toUpperCase() === rank;
    const group = table.names.findIndex(isWanted);
    return group < 0 ? [] : [group];
  });
}

/** 0 when a name starts with the text, 1 when a later word does, else undefined. */
function matchOf(name: string, text: string): number | undefined {
  const lower = name.toLowerCase();
  if (lower.startsWith(text)) return 0;
  return lower.includes(` ${text}`) ? 1 : undefined;
}

/**
 * The groups that best match some text: names that start with it first, then the ones with more species.
 * @param text Empty for the familiar groups.
 */
export function searchGroups(table: GroupTable, names: EnglishNames, text: string): GroupName[] {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return familiarGroups(table).map((group) => nameOf(table, names, group));
  return table.names
    .flatMap((name, group) => {
      const english = names.get(keyOf(rankOf(table, group), name)) ?? '';
      const matches = [matchOf(name, wanted), matchOf(english, wanted)].filter((match) => match !== undefined);
      return matches.length ? [{ group, match: Math.min(...matches) }] : [];
    })
    .sort((left, right) => left.match - right.match || table.species[right.group]! - table.species[left.group]!)
    .slice(0, MOST_RESULTS)
    .map(({ group }) => nameOf(table, names, group));
}
