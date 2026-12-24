/** Points for What On Earth Was That?: half a round for naming the animal, half for pinning where it lives. */
import { ROUNDS } from './pack';

export const NAME_POINTS = 500;
export const MAX_PIN_POINTS = 500;
export const MAX_SCORE = ROUNDS * (NAME_POINTS + MAX_PIN_POINTS);

/** A pin this close scores in full: about two of the grid's cells, so nobody loses points to its coarseness. */
export const BULLSEYE_KM = 200;
/** Every further stretch of this many km cuts the points to about a third. */
const FALLOFF_KM = 1500;

/**
 * Points for a pin.
 * @param distanceKm How far it is from the nearest place the animal is recorded; null for no pin.
 */
export function pinPoints(distanceKm: number | null): number {
  if (distanceKm === null) return 0;
  const missedBy = Math.max(0, distanceKm - BULLSEYE_KM);
  return Math.round(MAX_PIN_POINTS * Math.exp(-missedBy / FALLOFF_KM));
}

/** What the game calls a player, by the least share of the points that earns it. */
const TITLES = [
  { share: 1, title: 'You are the animal' },
  { share: 0.85, title: 'Suspiciously good at this' },
  { share: 0.65, title: 'Fluent in Swamp' },
  { share: 0.45, title: 'Promising set of ears' },
  { share: 0.25, title: 'Mostly indoors' },
  { share: 0, title: 'Has never been outside' },
] as const;

/** The title a score earns. */
export function titleFor(score: number): string {
  return TITLES.find(({ share }) => score >= share * MAX_SCORE)!.title;
}
