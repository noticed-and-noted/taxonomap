/** Where an invader can live, and how well: by climate, or because the real one has been recorded there. */
import type { Invader, Place, Table, TraitId, World } from './types';

/** Below this a place is no use to it at all. */
const LEAST_FIT = 0.15;
/** The real one lives there, whatever the averages of a 300 km cell say. */
const RECORDED_FIT = 0.7;
/** Degrees from "just survives" to "thrives". */
const EASE_DEGREES = 7;
/** What the hardy trait adds. */
const HARDY_DEGREES = 5;
const HARDY_RAIN = 1.5;
/** With less than this share of the rain it likes, nothing grows. */
const DRIEST_SHARE = 0.4;
const POOR_LAND_LIFT = 0.35;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** How well a climate suits an invader, 0 to 1. */
export function climateFit({ needs }: Invader, place: Place, traits: readonly TraitId[]): number {
  const isHardy = traits.includes('hardy');
  const slack = isHardy ? HARDY_DEGREES : 0;
  const rain = place.rain * (isHardy ? HARDY_RAIN : 1);
  return Math.min(
    clamp((place.coldest - needs.coldest + slack) / EASE_DEGREES),
    clamp((place.warmest - needs.summer + slack) / EASE_DEGREES),
    clamp((needs.hottest - place.warmest + slack) / EASE_DEGREES),
    clamp((rain / needs.rain - DRIEST_SHARE) / (1 - DRIEST_SHARE)),
  );
}

function fitOf({ world, invader }: Table, index: number, traits: readonly TraitId[]): number {
  const climate = climateFit(invader, world.places[index]!, traits);
  const known = world.records[invader.id][index]! >= 0 ? Math.max(climate, RECORDED_FIT) : climate;
  if (known < LEAST_FIT) return 0;
  return traits.includes('anywhere') ? Math.min(1, known + POOR_LAND_LIFT) : known;
}

const known = new WeakMap<World, Map<string, Float32Array>>();

/** How well every place suits an invader with its traits, kept between turns. */
export function fits(table: Table, traits: readonly TraitId[] = []): Float32Array {
  const kept = known.get(table.world) ?? new Map<string, Float32Array>();
  known.set(table.world, kept);
  const key = [table.invader.id, traits.includes('hardy'), traits.includes('anywhere')].join();
  const found = kept.get(key) ?? Float32Array.from(table.world.places, (_place, index) => fitOf(table, index, traits));
  kept.set(key, found);
  return found;
}

/** Whether an invader could live in each place before it evolves: the world it plays for. */
export const isHome = (table: Table, index: number): boolean => fits(table)[index]! > 0;
