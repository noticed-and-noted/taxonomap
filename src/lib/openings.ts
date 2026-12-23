/** Where a species or group found in the header search can open: the "Open in" choices of its preview. */
import { DESTINATIONS, type DestinationId } from './destinations';
import type { Rank } from './gbif';

export type OpeningId = DestinationId | 'about';

export interface Opening {
  id: OpeningId;
  label: string;
  /** What Enter does when this is the main choice, for the key hints. */
  action: string;
  /** 24×24 stroke path. */
  icon: string;
}

const ACTIONS: Record<OpeningId, string> = {
  explore: 'Filter the map',
  near: 'Filter Near me',
  areas: 'Filter Areas',
  richness: 'Show in Richness',
  series: 'Show in Time series',
  tree: 'Show in the tree',
  about: 'About',
};

const ABOUT_ICON = 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18zM12 11v5M12 8h.01';

const OPENINGS: ReadonlyMap<OpeningId, Opening> = new Map<OpeningId, Opening>([
  ...DESTINATIONS.map(({ id, label, icon }) => [id, { id, label, icon, action: ACTIONS[id] }] as const),
  ['about', { id: 'about', label: 'About', icon: ABOUT_ICON, action: ACTIONS.about }] as const,
]);

/** The ranks Richness maps. */
const GROUP_RANKS: ReadonlySet<Rank> = new Set(['KINGDOM', 'PHYLUM', 'CLASS', 'ORDER', 'FAMILY', 'GENUS']);

/** Whether a rank is a group, which Richness may have a map of. */
export const isGroupRank = (rank: Rank): boolean => GROUP_RANKS.has(rank);

/**
 * Where a taxon can open, the main choice first: where the viewer is, when it can open there, else Explore.
 * Near me and Areas, which it can only filter, are listed only from within.
 * @param current Where the viewer is.
 * @param canShowRichness Whether Richness has, or may yet turn out to have, a map of it.
 */
export function openingsFor(rank: Rank, current: OpeningId, canShowRichness = true): Opening[] {
  const ids: OpeningId[] = ['explore', ...(isGroupRank(rank) ? ['richness' as const] : []), 'series', 'tree', 'about'];
  const isFilteredHere = current === 'near' || current === 'areas';
  const canOpenHere = current === 'richness' ? canShowRichness && ids.includes(current) : ids.includes(current);
  const ordered = isFilteredHere || canOpenHere ? [current, ...ids.filter((id) => id !== current)] : ids;
  return ordered.map((id) => OPENINGS.get(id)!);
}
