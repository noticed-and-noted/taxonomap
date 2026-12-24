/** The shapes Rewild is built from: a valley, the species that can come back to it, and a run of years there. */

export const KINDS = [
  'grass',
  'flower',
  'shrub',
  'tree',
  'insect',
  'fish',
  'small',
  'grazer',
  'hunter',
  'apex',
] as const;
export type Kind = (typeof KINDS)[number];

export const LAND = ['soil', 'water', 'shade'] as const;
/** The three things about the land itself, each from 0 (none) to 1. */
export type Land = Record<(typeof LAND)[number], number>;

export const VALLEY_IDS = ['glen', 'lamar', 'coa', 'gorongosa'] as const;
export type ValleyId = (typeof VALLEY_IDS)[number];

/** How a silhouette moves about the valley. */
export type Gait = 'rooted' | 'walks' | 'hops' | 'flies' | 'soars' | 'swims';

/** How a plant is drawn. */
export type Form = 'tuft' | 'bush' | 'bloom' | 'conifer' | 'slim' | 'round' | 'umbrella' | 'baobab';

/** What Global Biotic Interactions has for a link in the food web: these two species, close relatives, or nothing. */
export type Backing = 'species' | 'relative' | 'none';

export interface Photo {
  url: string;
  credit: string;
  licence: string;
}

/** One species that can come back, as baked. */
export interface Species {
  /** GBIF's key. */
  key: number;
  scientific: string;
  english: string;
  kind: Kind;
  gait: Gait;
  form?: Form;
  facesRight?: boolean;
  /** One line on what it does for the valley. */
  note: string;
  /** Places in the valley's list of what it eats. */
  eats: readonly number[];
  /** Places in the list of the plants it pollinates or spreads. */
  helps: readonly number[];
  /** The least soil, water and shade it lives with in full numbers. */
  needs: Partial<Land>;
  /** What a full population adds to the land. */
  gives: Partial<Land>;
  /** How hard it feeds, where that differs from its kind. */
  bite?: number;
  /** How well GloBI backs each entry of `eats`. */
  backing: readonly Backing[];
  /** GBIF's records of it near the valley, and the year of the latest. */
  records: number;
  lastYear: number;
  photo?: Photo;
  /** How tall it stands in the scene, against a 1 for a grown tree. */
  height: number;
}

/** A silhouette: an SVG path in a box as wide as `width` and 100 tall. */
export interface Shape {
  path: string;
  width: number;
  credit: string;
  /** The address of its licence. */
  licence: string;
}

/** Everything the page loads for one valley. */
export interface Wildlife {
  species: readonly Species[];
  /** One silhouette per species, in the same order; null for plants, which are drawn by their form. */
  shapes: readonly (Shape | null)[];
}
