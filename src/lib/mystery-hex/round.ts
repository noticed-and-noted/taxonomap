/** The rules of a round of Mystery Hex: what a guess is worth, when it ends and how it is shared. */
import { distanceKm, type Place } from './geo';

export const MAX_GUESSES = 5;
/** A guess this close finds the hexagon: it lands in it, or about a hexagon away. */
export const FOUND_WITHIN_KM = 200;

/** How warm a guess is, nearest first, with its square in a shared result. */
const WARMTH = [
  { withinKm: FOUND_WITHIN_KM, square: '🟩' },
  { withinKm: 1000, square: '🟨' },
  { withinKm: 3000, square: '🟧' },
  { withinKm: Infinity, square: '🟥' },
];

export type RoundStatus = 'playing' | 'found' | 'missed';

const isFound = (guess: Place, centre: Place) => distanceKm(guess, centre) <= FOUND_WITHIN_KM;

/** Where a round stands after its guesses. */
export function roundStatus(guesses: readonly Place[], centre: Place): RoundStatus {
  if (guesses.some((guess) => isFound(guess, centre))) return 'found';
  return guesses.length >= MAX_GUESSES ? 'missed' : 'playing';
}

/** How many clues show: one to start with and one more for each miss, or all of them once the round is over. */
export function cluesShown(guesses: readonly Place[], centre: Place): number {
  return roundStatus(guesses, centre) === 'playing' ? guesses.length + 1 : MAX_GUESSES;
}

/** A finished round as text to paste, which gives nothing of the answer away. */
export function shareText(number: number, guesses: readonly Place[], centre: Place, url: string): string {
  const score = roundStatus(guesses, centre) === 'found' ? guesses.length : 'X';
  const squares = guesses.map((guess) => {
    const distance = distanceKm(guess, centre);
    return WARMTH.find(({ withinKm }) => distance <= withinKm)!.square;
  });
  return `Mystery Hex ${number} · ${score}/${MAX_GUESSES}\n${squares.join('')}\n${url}`;
}
