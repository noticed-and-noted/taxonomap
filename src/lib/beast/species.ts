/** What a beast's card says about its species: its names, what kind of animal it is and how often it is recorded. */
import { loadNameIndex } from '~/lib/data/name-index';
import { getSpecies, monthCounts, occurrenceFacets, type NameUsage } from '~/lib/gbif';
import { commonNames } from '~/lib/species/groups';

export interface BeastSpecies {
  key: number;
  /** Its common name, or its scientific one when it has none. */
  name: string;
  scientificName: string;
  /** `name` is the scientific one. */
  isScientific: boolean;
  /** "Bird", "Insect"; "Animal" for the classes with no everyday name. */
  kind: string;
  /** Records on GBIF, worldwide and in any year. */
  records: number;
  rarity: Rarity;
  /** The month it is most recorded in, 1–12. */
  peakMonth: number;
}

export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

/** Each tier holds the species with fewer records than its limit. It measures records, not how many animals live. */
const RARITY_LIMITS: readonly [limit: number, rarity: Rarity][] = [
  [1_000, 'Legendary'],
  [10_000, 'Epic'],
  [100_000, 'Rare'],
  [1_000_000, 'Uncommon'],
];

/** The tier for a species with this many records on GBIF. */
export function rarityOf(records: number): Rarity {
  return RARITY_LIMITS.find(([limit]) => records < limit)?.[1] ?? 'Common';
}

/** Everyday words for GBIF's classes. */
const KIND_BY_CLASS: Record<string, string> = {
  Aves: 'Bird',
  Mammalia: 'Mammal',
  Insecta: 'Insect',
  Arachnida: 'Arachnid',
  Amphibia: 'Amphibian',
  Squamata: 'Reptile',
  Testudines: 'Reptile',
  Crocodylia: 'Reptile',
  Reptilia: 'Reptile',
  Gastropoda: 'Slug or snail',
  Bivalvia: 'Bivalve',
  Cephalopoda: 'Cephalopod',
  Malacostraca: 'Crustacean',
  Elasmobranchii: 'Shark or ray',
  Diplopoda: 'Millipede',
  Chilopoda: 'Centipede',
  Collembola: 'Springtail',
};

/** What kind of animal a species is, in a word or two. */
export function kindOf(usage: Pick<NameUsage, 'phylum' | 'class'>): string {
  // GBIF files bony fish under no class at all.
  if (!usage.class) return usage.phylum === 'Chordata' ? 'Fish' : 'Animal';
  return KIND_BY_CLASS[usage.class] ?? 'Animal';
}

/** Common names by species key, from the baked index as elsewhere in the app, then looked up for any it lacks. */
export async function beastNames(keys: readonly number[], signal: AbortSignal): Promise<Map<number, string>> {
  const nameIndex = await loadNameIndex();
  const names = new Map(
    keys.flatMap((key): [number, string][] => {
      const name = nameIndex?.get(key)?.commonName;
      return name ? [[key, name]] : [];
    }),
  );
  const unnamed = keys.filter((key) => !names.has(key));
  return unnamed.length ? new Map([...names, ...(await commonNames(unnamed, signal))]) : names;
}

/**
 * A species as its card describes it.
 * @param commonName Its common name when the caller knows it, null for none; looked up when left out.
 */
export async function loadBeastSpecies(
  key: number,
  signal: AbortSignal,
  commonName?: string | null,
): Promise<BeastSpecies> {
  const [usage, { count, facets }, name] = await Promise.all([
    getSpecies(key, signal),
    occurrenceFacets({ taxonKey: key }, ['month'], { signal }),
    commonName === undefined ? beastNames([key], signal).then((names) => names.get(key)) : commonName,
  ]);
  const months = monthCounts(facets['month'] ?? []);
  const scientificName = usage.canonicalName ?? usage.scientificName;
  return {
    key,
    name: name ?? scientificName,
    scientificName,
    isScientific: !name,
    kind: kindOf(usage),
    records: count,
    rarity: rarityOf(count),
    peakMonth: months.indexOf(Math.max(...months)) + 1,
  };
}
