/** Colours for the Tree of Life's charts. */
import type { TreeNode } from './model';

/**
 * Okabe–Ito, colour-blind safe, one hue per kingdom. Archaea swaps the
 * palette's yellow for a mid violet, as the yellow is lost on paper.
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

const DARK_INK = '#0c120f';
const LIGHT_INK = '#ffffff';
/** How far a tint goes to white, for each level in. */
const TINT_SHARES = [0, 0.28, 0.46, 0.6, 0.72] as const;
const CHANNEL_STARTS = [1, 3, 5] as const;

/** A `#rrggbb` colour's channels, 0 to 255. */
const channelsOf = (hex: string) => CHANNEL_STARTS.map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

/** WCAG relative luminance. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = channelsOf(hex).map((channel) => {
    const level = channel / 255;
    return level <= 0.04045 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast between two `#rrggbb` colours, 1 to 21. */
export function contrast(first: string, second: string): number {
  const [darker = 0, lighter = 0] = [luminance(first), luminance(second)].sort((left, right) => left - right);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The ink, dark or white, that reads better on a solid fill. The fills are the same in both themes, so the ink is. */
export function inkOn(fill: string): string {
  return contrast(DARK_INK, fill) >= contrast(LIGHT_INK, fill) ? DARK_INK : LIGHT_INK;
}

/**
 * A lighter version of a fill, for what sits inside it or stands for several groups.
 * @param depth How many levels in; lighter with each.
 */
export function tintOf(fill: string, depth = 1): string {
  const share = TINT_SHARES[Math.min(depth, TINT_SHARES.length - 1)] ?? 0;
  const mixed = channelsOf(fill).map((channel) => Math.round(channel + (255 - channel) * share));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
