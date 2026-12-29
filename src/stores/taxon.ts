/**
 * Display info (names + rank) for the selected taxa, derived from
 * $taxonKeys. Uses the baked name index first, then GBIF for the taxon and
 * iNaturalist (or GBIF) for its common name.
 */
import { atom, onMount } from 'nanostores';
import { nameIndexWithin } from '~/lib/data/name-index';
import { getSpecies, getVernacularNames, type NameHit, type Rank } from '~/lib/gbif';
import { inatNames } from '~/lib/photos/taxon-photos';
import { englishName } from '~/lib/species/names';
import { MAX_TAXA, $taxonKeys } from './explorer';

export interface TaxonInfo {
  key: number;
  scientificName: string;
  commonName?: string;
  rank: Rank;
  /** A placeholder whose names are still being looked up. */
  loading?: true;
}

/**
 * A taxon's English name: iNaturalist's (no request when remembered from a visit before, and
 * shared with the taxon's photo lookup otherwise), else the pick from GBIF's names (cached).
 */
async function taxonCommonName(key: number, rank: Rank): Promise<string | null> {
  const fromInat = await inatNames([{ key, rank }]).catch(() => null);
  const inatName = fromInat?.get(key);
  if (inatName) return inatName;
  // A taxon without its common name still beats no taxon.
  const vernaculars = await getVernacularNames(key).catch(() => null);
  return englishName(vernaculars?.results ?? [], key);
}

/** Names for a taxon key: the baked name index first, then the taxon from GBIF and its common name (cached). */
export async function lookupTaxon(key: number): Promise<TaxonInfo | null> {
  // A one-tap group keeps its own name after a reload (iNaturalist calls Fungi "Fungi Including Lichens").
  const groupTaxon = TAXON_GROUPS.flatMap((group) => group.taxa).find((taxon) => taxon.key === key);
  if (groupTaxon) return groupTaxon;
  const nameIndex = await nameIndexWithin();
  const hit = nameIndex?.get(key);
  if (hit) return taxonFromHit(hit);
  try {
    const usage = await getSpecies(key);
    const commonName = await taxonCommonName(key, usage.rank);
    return {
      key,
      scientificName: usage.canonicalName ?? usage.scientificName,
      rank: usage.rank,
      ...(commonName && { commonName }),
    };
  } catch {
    return null;
  }
}

const names = new Map<number, TaxonInfo>();

/** Display info for $taxonKeys, in key order; placeholders until names resolve (or if lookup fails). */
export const $taxa = atom<TaxonInfo[]>([]);

function info(key: number, isLoading = false): TaxonInfo {
  return (
    names.get(key) ?? { key, scientificName: `Taxon ${key}`, rank: 'UNRANKED', ...(isLoading && { loading: true }) }
  );
}

async function resolve(keys: readonly number[]): Promise<void> {
  // Placeholders first, so chips render immediately.
  $taxa.set(keys.map((key) => info(key, true)));
  const missing = keys.filter((key) => !names.has(key));
  if (!missing.length) return;
  const found = await Promise.all(missing.map(lookupTaxon));
  for (const taxon of found) if (taxon) names.set(taxon.key, taxon);
  // Only publish if the selection has not moved on meanwhile.
  if ($taxonKeys.get() === keys) $taxa.set(keys.map((key) => info(key)));
}

onMount($taxa, () => $taxonKeys.subscribe((keys) => void resolve(keys)));

/** A search result (or index entry) as display info. */
export function taxonFromHit(
  hit: Pick<NameHit, 'key' | 'scientificName' | 'rank' | 'commonName' | 'isNamePending'>,
): TaxonInfo {
  return {
    key: hit.key,
    scientificName: hit.scientificName,
    rank: hit.rank,
    ...(hit.isNamePending ? { loading: true } : hit.commonName && { commonName: hit.commonName }),
  };
}

/** Seed the cache when the caller already knows the names (search picks). */
export function primeTaxonInfo(taxon: TaxonInfo): void {
  names.set(taxon.key, taxon);
}

export type AddTaxonResult = 'added' | 'already' | 'full';

/** Add a taxon to the What filter (records of any selected taxon are shown). */
export function addTaxon(taxon: TaxonInfo): AddTaxonResult {
  const keys = $taxonKeys.get();
  if (keys.includes(taxon.key)) return 'already';
  if (keys.length >= MAX_TAXA) return 'full';
  // A taxon still awaiting its name is looked up by the selection instead, so it can't stick with the wrong one.
  if (!taxon.loading) primeTaxonInfo(taxon);
  $taxonKeys.set([...keys, taxon.key].sort((left, right) => left - right));
  return 'added';
}

/** Make a taxon the What filter's only selection, replacing any applied ones. */
export function replaceTaxa(taxon: TaxonInfo): void {
  if (!taxon.loading) primeTaxonInfo(taxon);
  $taxonKeys.set([taxon.key]);
}

/** Takes a taxon out of the selection. */
export function removeTaxon(key: number): void {
  $taxonKeys.set($taxonKeys.get().filter((existing) => existing !== key));
}

export interface TaxonGroup {
  label: string;
  taxa: readonly TaxonInfo[];
}

/**
 * Familiar groups for one-tap What filters: animals, then plants and fungi. Reptiles are three
 * classes in GBIF's backbone (Reptilia has no records). Crustaceans are Malacostraca (crabs,
 * lobsters, shrimps, woodlice), the bulk of their records; mosses also sit inside Plants.
 */
export const TAXON_GROUPS: readonly TaxonGroup[] = [
  {
    label: 'Birds',
    taxa: [{ key: 212, scientificName: 'Aves', commonName: 'Birds', rank: 'CLASS' }],
  },
  {
    label: 'Mammals',
    taxa: [{ key: 359, scientificName: 'Mammalia', commonName: 'Mammals', rank: 'CLASS' }],
  },
  {
    label: 'Reptiles',
    taxa: [
      { key: 11592253, scientificName: 'Squamata', commonName: 'Lizards and snakes', rank: 'CLASS' },
      { key: 11418114, scientificName: 'Testudines', commonName: 'Turtles', rank: 'CLASS' },
      { key: 11493978, scientificName: 'Crocodylia', commonName: 'Crocodilians', rank: 'CLASS' },
    ],
  },
  {
    label: 'Amphibians',
    taxa: [{ key: 131, scientificName: 'Amphibia', commonName: 'Amphibians', rank: 'CLASS' }],
  },
  {
    label: 'Fish',
    taxa: [{ key: 204, scientificName: 'Actinopterygii', commonName: 'Ray-finned fishes', rank: 'CLASS' }],
  },
  {
    label: 'Insects',
    taxa: [{ key: 216, scientificName: 'Insecta', commonName: 'Insects', rank: 'CLASS' }],
  },
  {
    label: 'Arachnids',
    taxa: [{ key: 367, scientificName: 'Arachnida', commonName: 'Arachnids', rank: 'CLASS' }],
  },
  {
    label: 'Molluscs',
    taxa: [{ key: 52, scientificName: 'Mollusca', commonName: 'Molluscs', rank: 'PHYLUM' }],
  },
  {
    label: 'Crustaceans',
    taxa: [{ key: 229, scientificName: 'Malacostraca', commonName: 'Crabs, lobsters and woodlice', rank: 'CLASS' }],
  },
  {
    label: 'Plants',
    taxa: [{ key: 6, scientificName: 'Plantae', commonName: 'Plants', rank: 'KINGDOM' }],
  },
  {
    label: 'Mosses',
    taxa: [{ key: 35, scientificName: 'Bryophyta', commonName: 'Mosses', rank: 'PHYLUM' }],
  },
  {
    label: 'Fungi',
    taxa: [{ key: 5, scientificName: 'Fungi', commonName: 'Fungi', rank: 'KINGDOM' }],
  },
];

/** The one-tap group whose taxa are exactly these, if any. */
export function groupOf(taxonKeys: readonly number[]): TaxonGroup | undefined {
  return TAXON_GROUPS.find(
    ({ taxa }) => taxa.length === taxonKeys.length && taxa.every(({ key }) => taxonKeys.includes(key)),
  );
}

/** Add all of `taxa` to the What filter, or remove them all when they are all there already (one history step). */
export function toggleTaxa(taxa: readonly TaxonInfo[]): AddTaxonResult | 'removed' {
  const keys = $taxonKeys.get();
  const mine = new Set(taxa.map((taxon) => taxon.key));
  if (taxa.every((taxon) => keys.includes(taxon.key))) {
    $taxonKeys.set(keys.filter((key) => !mine.has(key)));
    return 'removed';
  }
  const next = new Set([...keys, ...mine]);
  if (next.size > MAX_TAXA) return 'full';
  for (const taxon of taxa) primeTaxonInfo(taxon);
  $taxonKeys.set([...next].sort((left, right) => left - right));
  return 'added';
}
