/** What Closer Cousin says: its questions, and the message a player sends a friend. */
import type { CousinQuestion } from './questions';
import type { CousinRound } from './run';
import { phraseOf } from './species';

/** "Which is the closer cousin of the fly agaric?" */
export const questionTitle = ({ subject }: CousinQuestion): string =>
  `Which is the closer cousin of ${phraseOf(subject)}?`;

/** "Is the fly agaric closer to you or the English oak?", in the order the choices were shown, so it gives nothing away. */
export function dilemma({ subject, choices: [left, right] }: CousinRound): string {
  return `Is ${phraseOf(subject)} closer to ${phraseOf(left)} or ${phraseOf(right)}?`;
}

/** The answer in a sentence: "The fly agaric is closer to you than to the English oak." */
export function answerSentence({ subject, closer, farther }: CousinQuestion): string {
  const sentence = `${phraseOf(subject)} is closer to ${phraseOf(closer)} than to ${phraseOf(farther)}.`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** "7 in a row", or how it feels to have none. */
export const streakWords = (streak: number): string =>
  streak === 0 ? 'Out on the first question' : `${streak} in a row`;

/**
 * The message to send with a challenge link.
 * @param lostOn The question that ended the run; null when the player answered them all.
 */
export function challengeMessage(streak: number, lostOn: CousinRound | null): string {
  const score = `Closer Cousin: ${streakWords(streak).toLowerCase()}.`;
  if (!lostOn) return `${score} That’s every question there is. Can you match it?`;
  return `${score} This one got me: ${dilemma(lostOn)}`;
}

/**
 * How a finished run compares with the one it was challenged with.
 * @returns Null when there was no challenge.
 */
export function challengeResult(streak: number, streakToBeat: number | null): string | null {
  if (streakToBeat === null) return null;
  if (streak > streakToBeat) return `You beat their ${streakToBeat}.`;
  if (streak === streakToBeat) return `You matched their ${streakToBeat}.`;
  return `They got ${streakToBeat}.`;
}
