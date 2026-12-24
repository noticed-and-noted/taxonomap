/**
 * Turns records into metres. A dive is five questions, and the least-recorded answer to every one of them
 * reaches the bottom of the Challenger Deep.
 */
import type { AnswerRow } from './answers';

/** The Challenger Deep, the deepest known point of the ocean. */
export const DEEPEST_M = 10_935;

/** Any answer that fits gets this far below the surface. */
const SHALLOWEST_ANSWER_M = 187;

/** The least-recorded answer to a question: a fifth of the way down. */
export const DEEPEST_ANSWER_M = 2187;

/** The ocean's zones by where each one ends, in metres. */
const ZONES = [
  { name: 'Sunlight zone', bottom: 200 },
  { name: 'Twilight zone', bottom: 1000 },
  { name: 'Midnight zone', bottom: 4000 },
  { name: 'Abyss', bottom: 6000 },
  { name: 'Ocean trenches', bottom: Number.POSITIVE_INFINITY },
] as const;

/** The ocean zone at a depth. */
export function zoneAt(depth: number): string {
  if (depth <= 0) return 'Surface';
  return ZONES.find((zone) => depth <= zone.bottom)!.name;
}

/**
 * How deep an answer dives, in metres. Records span many orders of magnitude, so depth follows their logarithm:
 * half the records is the same step down wherever it falls.
 * @param records The answer's records.
 * @param answers Every answer to the question, most recorded first.
 */
export function answerDepth(records: number, answers: readonly AnswerRow[]): number {
  const most = Math.log(answers[0]![3]);
  const fewest = Math.log(answers.at(-1)![3]);
  const descent = most === fewest ? 1 : (most - Math.log(records)) / (most - fewest);
  return Math.round(SHALLOWEST_ANSWER_M + descent * (DEEPEST_ANSWER_M - SHALLOWEST_ANSWER_M));
}
