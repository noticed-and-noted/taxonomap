/**
 * The species Analyse's picker opens with: well-known migrants, and species that were introduced or have spread.
 * Keys were matched once with GBIF's `species/match`. Each tag is backed by data, and unit tests keep them in step:
 * Migrates by the EOL table (`src/data/migration/`), Introduced and Invasive by the GRIIS one (`src/data/griis/`),
 * Invasive where at least one country lists it as such. Migrants GRIIS lists somewhere (the crane, in the UAE) keep
 * only Migrates, so they don't join Spread's examples. Migrants EOL doesn't cover (the monarch, painted lady) are
 * left out.
 */
import { normalise } from '~/lib/data/name-index';
import type { AnalyseView } from '~/stores/analyse';

/** Why a species is on the list. */
export type AnalyseTag = 'Migrates' | 'Partly migrates' | 'Introduced' | 'Invasive';

/** A row in Analyse's species picker. */
export interface AnalyseSpecies {
  key: number;
  commonName: string;
  scientificName: string;
  /** What kind of living thing it is, so typing "bird" or "beetle" finds it. */
  group: string;
  tags: readonly AnalyseTag[];
}

export const STARTING_SPECIES: readonly AnalyseSpecies[] = [
  { key: 9515886, commonName: 'Barn swallow', scientificName: 'Hirundo rustica', group: 'Bird', tags: ['Migrates'] },
  { key: 2481912, commonName: 'White stork', scientificName: 'Ciconia ciconia', group: 'Bird', tags: ['Migrates'] },
  { key: 5228676, commonName: 'Common swift', scientificName: 'Apus apus', group: 'Bird', tags: ['Migrates'] },
  { key: 5229230, commonName: 'Arctic tern', scientificName: 'Sterna paradisaea', group: 'Bird', tags: ['Migrates'] },
  { key: 5231918, commonName: 'Common cuckoo', scientificName: 'Cuculus canorus', group: 'Bird', tags: ['Migrates'] },
  {
    key: 5228514,
    commonName: 'Ruby-throated hummingbird',
    scientificName: 'Archilochus colubris',
    group: 'Bird',
    tags: ['Migrates'],
  },
  { key: 2474950, commonName: 'Common crane', scientificName: 'Grus grus', group: 'Bird', tags: ['Migrates'] },
  {
    key: 2481681,
    commonName: 'Bar-tailed godwit',
    scientificName: 'Limosa lapponica',
    group: 'Bird wader',
    tags: ['Migrates'],
  },
  {
    key: 5220086,
    commonName: 'Humpback whale',
    scientificName: 'Megaptera novaeangliae',
    group: 'Mammal whale',
    tags: ['Migrates'],
  },
  {
    key: 7595433,
    commonName: 'Atlantic salmon',
    scientificName: 'Salmo salar',
    group: 'Fish',
    tags: ['Migrates'],
  },
  {
    key: 2441105,
    commonName: 'Blue wildebeest',
    scientificName: 'Connochaetes taurinus',
    group: 'Mammal',
    tags: ['Migrates'],
  },
  { key: 5220114, commonName: 'Reindeer', scientificName: 'Rangifer tarandus', group: 'Mammal', tags: ['Migrates'] },
  {
    key: 9789983,
    commonName: 'Leatherback sea turtle',
    scientificName: 'Dermochelys coriacea',
    group: 'Reptile turtle',
    tags: ['Migrates'],
  },
  { key: 2481765, commonName: 'Red knot', scientificName: 'Calidris canutus', group: 'Bird wader', tags: ['Migrates'] },
  {
    key: 5231240,
    commonName: 'Northern wheatear',
    scientificName: 'Oenanthe oenanthe',
    group: 'Bird',
    tags: ['Migrates'],
  },
  {
    key: 2475443,
    commonName: 'European bee-eater',
    scientificName: 'Merops apiaster',
    group: 'Bird',
    tags: ['Migrates'],
  },
  {
    key: 2479226,
    commonName: 'Rose-ringed parakeet',
    scientificName: 'Psittacula krameri',
    group: 'Bird',
    tags: ['Invasive'],
  },
  {
    key: 2498252,
    commonName: 'Egyptian goose',
    scientificName: 'Alopochen aegyptiaca',
    group: 'Bird',
    tags: ['Invasive'],
  },
  {
    key: 2495696,
    commonName: 'Eurasian collared dove',
    scientificName: 'Streptopelia decaocto',
    group: 'Bird',
    tags: ['Invasive'],
  },
  {
    key: 4989904,
    commonName: 'Harlequin ladybird',
    scientificName: 'Harmonia axyridis',
    group: 'Insect beetle',
    tags: ['Invasive'],
  },
  {
    key: 1311477,
    commonName: 'Asian hornet',
    scientificName: 'Vespa velutina',
    group: 'Insect wasp',
    tags: ['Invasive'],
  },
  {
    key: 4532122,
    commonName: 'Box tree moth',
    scientificName: 'Cydalima perspectalis',
    group: 'Insect moth',
    tags: ['Invasive'],
  },
  {
    key: 5157899,
    commonName: 'Spotted lanternfly',
    scientificName: 'Lycorma delicatula',
    group: 'Insect bug',
    tags: ['Invasive'],
  },
  {
    key: 2226990,
    commonName: 'Signal crayfish',
    scientificName: 'Pacifastacus leniusculus',
    group: 'Crustacean crayfish',
    tags: ['Invasive'],
  },
  {
    key: 2287072,
    commonName: 'Zebra mussel',
    scientificName: 'Dreissena polymorpha',
    group: 'Mollusc mussel',
    tags: ['Invasive'],
  },
  {
    key: 5219681,
    commonName: 'Grey squirrel',
    scientificName: 'Sciurus carolinensis',
    group: 'Mammal',
    tags: ['Invasive'],
  },
  {
    key: 5216933,
    commonName: 'Cane toad',
    scientificName: 'Rhinella marina',
    group: 'Amphibian frog',
    tags: ['Invasive'],
  },
  {
    key: 2889173,
    commonName: 'Japanese knotweed',
    scientificName: 'Reynoutria japonica',
    group: 'Plant',
    tags: ['Invasive'],
  },
  {
    key: 2891770,
    commonName: 'Himalayan balsam',
    scientificName: 'Impatiens glandulifera',
    group: 'Plant',
    tags: ['Invasive'],
  },
];

/**
 * The starting species whose names, group or tags contain the query (case and accents ignored).
 * @returns Every species for an empty query.
 */
export function filterStartingSpecies(query: string): readonly AnalyseSpecies[] {
  const needle = normalise(query);
  if (!needle) return STARTING_SPECIES;
  return STARTING_SPECIES.filter((species) =>
    [species.commonName, species.scientificName, species.group, ...species.tags].some((text) =>
      normalise(text).includes(needle),
    ),
  );
}

/** The tags that suit each view: migrants for Migration, introduced and invasive species for Spread. */
const VIEW_TAGS: Record<AnalyseView, readonly AnalyseTag[]> = {
  migration: ['Migrates', 'Partly migrates'],
  spread: ['Introduced', 'Invasive'],
};

/** The species with one of the view's tags, in their own order. */
export function speciesForView(speciesList: readonly AnalyseSpecies[], view: AnalyseView): AnalyseSpecies[] {
  return speciesList.filter((species) => species.tags.some((tag) => VIEW_TAGS[view].includes(tag)));
}
