/** Lays the food web out in tiers, plants at the bottom and top hunters at the top. */
import type { Kind, Species } from './types';

const TIERS: readonly { label: string; kinds: readonly Kind[] }[] = [
  { label: 'Top hunters', kinds: ['apex'] },
  { label: 'Hunters and scavengers', kinds: ['hunter'] },
  { label: 'Plant-eaters and fish', kinds: ['grazer', 'small', 'fish'] },
  { label: 'Insects', kinds: ['insect'] },
  { label: 'Plants', kinds: ['shrub', 'tree', 'flower', 'grass'] },
];

/** A species' place in the web, in hundredths of its width and height. */
export interface WebNode {
  place: number;
  x: number;
  y: number;
}

export interface WebLink {
  eater: WebNode;
  eaten: WebNode;
}

/** Everyone's place in the web, in the order of the cast. */
export function webNodes(cast: readonly Species[]): WebNode[] {
  const nodes = TIERS.flatMap(({ kinds }, tier) => {
    const members = cast.flatMap(({ kind }, place) => (kinds.includes(kind) ? [place] : []));
    return members.map((place, index) => {
      // A crowded tier sits in two staggered rows.
      const stagger = members.length > 5 ? (index % 2 ? 4 : -4) : 0;
      return { place, x: ((index + 0.5) / members.length) * 100, y: 10 + tier * 20 + stagger };
    });
  });
  return nodes.toSorted((left, right) => left.place - right.place);
}

/** Every feeding link between two places in the web. */
export const webLinks = (cast: readonly Species[], nodes: readonly WebNode[]): WebLink[] =>
  cast.flatMap(({ eats }, place) => eats.map((food) => ({ eater: nodes[place]!, eaten: nodes[food]! })));
