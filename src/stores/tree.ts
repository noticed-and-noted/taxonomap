/** Tree-of-life UI state (`taxon` is shared via explorer.ts). All but the sheet's height is URL-synced. */
import { atom } from 'nanostores';

import { codecs, urlAtom } from './url-sync';

/** Focused (zoomed) node; 0 = all life. */
export const $treeFocus = urlAtom(codecs.int('focus', null));
/** Desktop's layout; phones always have Blocks. An old link to the icicle (`layout=icicle`) reads as the default. */
export const $treeLayout = urlAtom(
  codecs.enumOf('layout', ['sunburst', 'blocks'] as const, 'sunburst', { history: 'replace' }),
);
export const $treeMetric = urlAtom(
  codecs.enumOf('metric', ['records', 'species'] as const, 'records', { history: 'replace' }),
);

/** The phone sheet's heights: its bar alone, half the page, or all of it. */
export const TREE_SHEET = { closed: 0, half: 1, full: 2 } as const;

/** The phone sheet's height. Kept here as Back mounts the page afresh, and must leave the sheet as it was. */
export const $treeSheetSnap = atom<number>(TREE_SHEET.closed);
