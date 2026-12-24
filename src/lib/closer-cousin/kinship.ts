/** Works out from the tree which species share a more recent ancestor. */
import type { SpeciesId } from './species';
import { TREE, type Clade } from './tree';

/** Every clade each species is in, from the root down. */
function lineagesUnder(root: Clade): Map<SpeciesId, Clade[]> {
  const lineages = new Map<SpeciesId, Clade[]>();

  const visit = (current: Clade, above: readonly Clade[]) => {
    const lineage = [...above, current];
    for (const member of current.members) {
      if (typeof member === 'string') lineages.set(member, lineage);
      else visit(member, lineage);
    }
  };

  visit(root, []);
  return lineages;
}

const LINEAGES = lineagesUnder(TREE);

/** The clades a species is in, from the root down; none for one missing from the tree. */
export const lineageOf = (id: SpeciesId): readonly Clade[] => LINEAGES.get(id) ?? [];

/** The smallest clade on the tree that holds both species. */
export function sharedClade(first: SpeciesId, second: SpeciesId): Clade {
  const secondLineage = new Set(lineageOf(second));
  return lineageOf(first).findLast((current) => secondLineage.has(current)) ?? TREE;
}

/** Which of two species is the subject's closer relative; null where the tree can't tell. */
export function closerOf(subject: SpeciesId, left: SpeciesId, right: SpeciesId): SpeciesId | null {
  const lineage = lineageOf(subject);
  const leftDepth = lineage.indexOf(sharedClade(subject, left));
  const rightDepth = lineage.indexOf(sharedClade(subject, right));
  if (leftDepth === rightDepth) return null;
  return leftDepth > rightDepth ? left : right;
}
