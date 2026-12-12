/**
 * A cell's species split by class, as the Stats tab's row of blocks: the classes with the most species, each
 * sized by its share, then the rest together. Classes sharing a plain name (the two flowering-plant classes) count
 * as one, as the Species tab's group filter shows them.
 */

/**
 * Plain names for the classes most cells are made of. The tree snapshot has few common names at class rank, and
 * the two flowering-plant classes read as one group to most people.
 */
const PLAIN_CLASS_NAMES: Readonly<Record<number, string>> = {
  212: 'Birds',
  216: 'Insects',
  359: 'Mammals',
  131: 'Amphibians',
  11592253: 'Reptiles',
  204: 'Ray-finned fish',
  220: 'Flowering plants',
  196: 'Flowering plants',
  194: 'Conifers',
  367: 'Arachnids',
  225: 'Snails and slugs',
  229: 'Crustaceans',
  137: 'Bivalves',
  186: 'Mushrooms',
  180: 'Lichens and cup fungi',
  246: 'Mosses',
};

/** Classes shown as blocks of their own; the rest share one. */
const SHOWN_CLASSES = 4;
/** A block at least this share of the row is wide enough for its name and count. */
const NAMED_SHARE = 0.2;
/** A block at least this share is wide enough for its count alone. */
const COUNTED_SHARE = 0.1;

/** One class's species in a cell. */
export interface ClassSpecies {
  /** The class's plain name where it has one ("Birds"), else its scientific name. */
  label: string;
  species: number;
}

/** How much of a block's label fits inside it. */
export type BlockLabel = 'name' | 'count' | 'none';

/** One block of the row. */
export interface ClassBlock extends ClassSpecies {
  /** Its share of the row, 0 to 1. */
  share: number;
  fits: BlockLabel;
  /** The block of every class not shown on its own. */
  isOther: boolean;
}

/** A class's plain name where it has one. */
export function plainClassName(key: number): string | undefined {
  return PLAIN_CLASS_NAMES[key];
}

/** Adds up classes that share a label. */
function mergeByLabel(classes: readonly ClassSpecies[]): ClassSpecies[] {
  const merged = new Map<string, number>();
  for (const { label, species } of classes) merged.set(label, (merged.get(label) ?? 0) + species);
  return [...merged].map(([label, species]) => ({ label, species }));
}

/** What fits inside a block of this share. */
function fitsIn(share: number): BlockLabel {
  if (share >= NAMED_SHARE) return 'name';
  return share >= COUNTED_SHARE ? 'count' : 'none';
}

/**
 * The row of blocks: the classes with the most species, largest first, then every other species in one block.
 * @param totalSpecies Every species in the cell, so species in classes the facet left out still count as other.
 */
export function classBlocks(classes: readonly ClassSpecies[], totalSpecies: number): ClassBlock[] {
  const ranked = mergeByLabel(classes).sort((first, second) => second.species - first.species);
  const shown = ranked.slice(0, SHOWN_CLASSES);
  const shownSpecies = shown.reduce((sum, block) => sum + block.species, 0);
  const otherSpecies = Math.max(totalSpecies - shownSpecies, 0);
  const rowTotal = shownSpecies + otherSpecies;
  if (!rowTotal) return [];

  const blocks = shown.map((block) => ({ ...block, isOther: false }));
  if (otherSpecies) blocks.push({ label: 'Other classes', species: otherSpecies, isOther: true });
  return blocks.map((block) => {
    const share = block.species / rowTotal;
    return { ...block, share, fits: fitsIn(share) };
  });
}
