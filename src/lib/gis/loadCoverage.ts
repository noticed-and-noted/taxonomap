/** Loads how well recorded a selection's hexagons are, for the group on the map and for the main ones beside it. */
import { ALL_LIFE, groupOf, groupRef, loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import { nameOf } from '~/lib/richness/groupSearch';
import type { HexLevel } from '~/lib/richness/groupMaps';
import type { GridHex } from '~/lib/richness/hexGrid';
import { loadLand } from './land';
import { loadRatings, type GroupRatings } from './ratings';

/** A group's ratings, and what to call it. */
export interface RatedGroup {
  /** As a link names it (`groupRef`); null for all life. */
  reference: string | null;
  title: string;
  ratings: GroupRatings;
}

/** A selection's hexagons, and what the maps say of them. */
export interface Coverage {
  hexes: readonly GridHex[];
  /** How much of a hexagon is land, in percent. */
  landOf: (hex: GridHex) => number;
  /** The groups asked for, in that order. */
  groups: RatedGroup[];
}

/** What to load. */
export interface CoverageRequest {
  level: HexLevel;
  hexes: readonly GridHex[];
  /** Leaves out open sea with nothing recorded, for the hexagons in view. */
  isSkippingSea: boolean;
  /** The groups wanted, as links name them. */
  groups: readonly (string | null)[];
}

/** The groups the coverage tab lists: all life and the main ones, as links name them. */
export async function mainGroups(): Promise<(string | null)[]> {
  const { index, table } = await loadCatalogue();
  return Object.values(index.main).map((group) => groupRef(table, group));
}

/** What the page calls a group. */
export async function groupTitle(reference: string | null): Promise<string> {
  const catalogue = await loadCatalogue();
  return titleOf(catalogue, groupOf(catalogue.table, reference));
}

const titleOf = ({ table, names }: GroupCatalogue, group: number) => nameOf(table, names, group).title;

/**
 * Loads the ratings of some hexagons.
 * @throws Error when the maps can't be loaded.
 */
export async function loadCoverage(request: CoverageRequest): Promise<Coverage> {
  const [catalogue, land] = await Promise.all([loadCatalogue(), loadLand(request.level)]);
  const landOf = (hex: GridHex) => land[hex.place] ?? 0;
  const rate = (group: number, hexes: readonly GridHex[]) => loadRatings(catalogue.index, group, hexes);

  const allLife = request.isSkippingSea ? await rate(ALL_LIFE, request.hexes) : undefined;
  const hexes = allLife ? request.hexes.filter((hex) => landOf(hex) || allLife(hex).records) : request.hexes;
  const groups = await Promise.all(
    request.groups.map(async (reference): Promise<RatedGroup> => {
      const group = groupOf(catalogue.table, reference);
      return { reference, title: titleOf(catalogue, group), ratings: await rate(group, hexes) };
    }),
  );
  return { hexes, landOf, groups };
}
