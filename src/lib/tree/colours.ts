/** Colours for the Tree of Life, shared by the chart and the sidebar's bars. */
import type { TreeNode } from './model';

/**
 * Okabe–Ito, colour-blind safe, one hue per kingdom. Archaea swaps the
 * palette's yellow for a mid violet: labels are drawn in --bg, and paper
 * text on the yellow was unreadable (1.2:1).
 */
const KINGDOM_COLOURS: Record<string, string> = {
  Animalia: '#E69F00',
  Plantae: '#009E73',
  Fungi: '#CC79A7',
  Chromista: '#56B4E9',
  Bacteria: '#0072B2',
  Protozoa: '#D55E00',
  Archaea: '#8E6BC4',
  Viruses: '#999999',
};

const UNPLACED_COLOUR = '#8a9a90';

/** The colour of a node's kingdom. */
export function colourOf(node: TreeNode): string {
  return KINGDOM_COLOURS[node.kingdom] ?? UNPLACED_COLOUR;
}
