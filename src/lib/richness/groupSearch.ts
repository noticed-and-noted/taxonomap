/** Finding a species group by its scientific or English name. */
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

/** English names by scientific name. */
export type EnglishNames = ReadonlyMap<string, string>;

/** Offered before anything is typed. */
const FAMILIAR = new Map([
  ['Life', 'All life'],
  ['Aves', 'Birds'],
  ['Mammalia', 'Mammals'],
  ['Reptilia', 'Reptiles'],
  ['Amphibia', 'Amphibians'],
  ['Teleostei', 'Bony fishes'],
  ['Insecta', 'Insects'],
  ['Lepidoptera', 'Butterflies and moths'],
  ['Coleoptera', 'Beetles'],
  ['Arachnida', 'Arachnids'],
  ['Mollusca', 'Molluscs'],
  ['Plantae', 'Plants'],
  ['Fungi', 'Fungi'],
]);
/** The smallest groups with English names. A family or genus can share its scientific name with another group. */
const SMALLEST_NAMED = 'order';

const MOST_RESULTS = 8;

/**
 * English names from the baked Tree of Life, which goes down to orders, and for the familiar groups. They go by name
 * alone, as GBIF's snapshot ranks some groups differently: Squamata is an order there and a class in the tree.
 * @param tree Null when the build has none.
 */
export function englishNames(tree: TreeSnapshot | null): EnglishNames {
  const names = (tree?.nodes ?? []).flatMap(({ n: name, c: common }): [string, string][] =>
    common ? [[name, capitalise(common)]] : [],
  );
  return new Map([...names, ...FAMILIAR]);
}

const rankOf = ({ ranks, rankOf: codes }: GroupTable, group: number) => ranks[codes[group]!]!;

function englishOf(table: GroupTable, names: EnglishNames, group: number): string | undefined {
  const canBeNamed = table.rankOf[group]! <= table.ranks.indexOf(SMALLEST_NAMED);
  return canBeNamed ? names.get(table.names[group]!) : undefined;
}

/** How the page names a group. */
export function nameOf(table: GroupTable, names: EnglishNames, group: number): GroupName {
  const name = table.names[group]!;
  const rank = rankOf(table, group);
  const title = englishOf(table, names, group) ?? name;
  return { group, title, detail: rank === 'life' ? '' : `${name}, ${rank}`, species: table.species[group]! };
}

/** The familiar groups the table has. */
function familiarGroups({ names }: GroupTable): number[] {
  return [...FAMILIAR.keys()].map((name) => names.indexOf(name)).filter((group) => group >= 0);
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
      const english = englishOf(table, names, group) ?? '';
      const matches = [matchOf(name, wanted), matchOf(english, wanted)].filter((match) => match !== undefined);
      return matches.length ? [{ group, match: Math.min(...matches) }] : [];
    })
    .sort((left, right) => left.match - right.match || table.species[right.group]! - table.species[left.group]!)
    .slice(0, MOST_RESULTS)
    .map(({ group }) => nameOf(table, names, group));
}
