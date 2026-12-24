/** What every kind of species costs and how it grows and feeds, unless its own entry says otherwise. */
import type { Kind } from './types';

export interface KindRules {
  /** The heading it is listed under. */
  label: string;
  cost: number;
  /** How fast numbers climb, as a share a year while there is plenty of room. */
  growth: number;
  /** How much food, in full populations, keeps a full population fed. */
  hunger: number;
  /** How much of its food a full population eats in a year. */
  bite: number;
  /** The poorest soil it reaches full numbers on. */
  soil: number;
  /** What a full population adds to the land. */
  gives: { soil: number; shade: number };
}

const NOTHING = { soil: 0, shade: 0 };

export const KIND_RULES: Readonly<Record<Kind, KindRules>> = {
  grass: { label: 'Grasses', cost: 5, growth: 0.9, hunger: 0, bite: 0, soil: 0.1, gives: { soil: 0.12, shade: 0 } },
  flower: { label: 'Flowers', cost: 5, growth: 0.6, hunger: 0, bite: 0, soil: 0.15, gives: { soil: 0.05, shade: 0 } },
  shrub: { label: 'Shrubs', cost: 6, growth: 0.45, hunger: 0, bite: 0, soil: 0.2, gives: { soil: 0.1, shade: 0.06 } },
  tree: { label: 'Trees', cost: 10, growth: 0.3, hunger: 0, bite: 0, soil: 0.25, gives: { soil: 0.12, shade: 0.3 } },
  insect: { label: 'Insects', cost: 5, growth: 0.9, hunger: 0.6, bite: 0.04, soil: 0, gives: NOTHING },
  fish: { label: 'Fish', cost: 8, growth: 0.6, hunger: 0.7, bite: 0.08, soil: 0, gives: NOTHING },
  small: { label: 'Small animals', cost: 9, growth: 0.8, hunger: 0.8, bite: 0.14, soil: 0, gives: NOTHING },
  grazer: {
    label: 'Big plant-eaters',
    cost: 14,
    growth: 0.45,
    hunger: 1.2,
    bite: 0.35,
    soil: 0,
    gives: { soil: 0.05, shade: 0 },
  },
  hunter: { label: 'Hunters and scavengers', cost: 17, growth: 0.4, hunger: 1.0, bite: 0.22, soil: 0, gives: NOTHING },
  apex: { label: 'Top hunters', cost: 24, growth: 0.3, hunger: 1.3, bite: 0.3, soil: 0, gives: NOTHING },
};

const PLANTS: ReadonlySet<Kind> = new Set(['grass', 'flower', 'shrub', 'tree']);

/** Whether a kind grows rather than feeds. */
export const isPlant = (kind: Kind): boolean => PLANTS.has(kind);
