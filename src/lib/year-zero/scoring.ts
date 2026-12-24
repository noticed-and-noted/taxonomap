/** Points for a Year Zero guess, and the words and result text that go with them. */

/** A right guess, with no clue. */
export const FULL_POINTS = 100;
/** What each year out costs, so a guess 25 years out scores nothing. */
const POINTS_PER_YEAR_OUT = 4;
/** What the clue costs, taken off a round's points. */
export const CLUE_COST = 20;

/** How close a guess came, by the most years out it allows. */
const GRADES = [
  { yearsOut: 0, mark: '🎯', words: 'Spot on' },
  { yearsOut: 3, mark: '🟩', words: 'So close' },
  { yearsOut: 8, mark: '🟨', words: 'Not far off' },
  { yearsOut: 15, mark: '🟧', words: 'A fair way out' },
  { yearsOut: Infinity, mark: '🟥', words: 'A long way out' },
] as const;

/** A round as played. */
export interface PlayedRound {
  guess: number;
  stopYear: number;
  usedClue: boolean;
}

const yearsOut = ({ guess, stopYear }: PlayedRound) => Math.abs(guess - stopYear);

/** The points a round earned, from 0 to `FULL_POINTS`. */
export function pointsFor(round: PlayedRound): number {
  const points = FULL_POINTS - yearsOut(round) * POINTS_PER_YEAR_OUT - (round.usedClue ? CLUE_COST : 0);
  return Math.max(0, points);
}

/** How close a round's guess came, as a mark for the result text and in words. */
export function gradeOf(round: PlayedRound) {
  return GRADES.find((grade) => yearsOut(round) <= grade.yearsOut)!;
}

/** How far out a guess was and which way: "3 years too early"; empty when it was right. */
export function missInWords(round: PlayedRound): string {
  const out = yearsOut(round);
  if (!out) return '';
  return `${out} ${out === 1 ? 'year' : 'years'} too ${round.guess < round.stopYear ? 'early' : 'late'}`;
}

/** The points of every round together. */
export const totalPoints = (rounds: readonly PlayedRound[]): number =>
  rounds.reduce((total, round) => total + pointsFor(round), 0);

/**
 * A day's result to paste into a chat, which gives away no species or year.
 * @param link The game's address, for whoever reads it.
 */
export function resultText(game: number, rounds: readonly PlayedRound[], link: string): string {
  const marks = rounds.map((round) => gradeOf(round).mark).join('');
  return [`Taxonomap Year Zero #${game}`, `${marks} ${totalPoints(rounds)}/${rounds.length * FULL_POINTS}`, link].join(
    '\n',
  );
}
