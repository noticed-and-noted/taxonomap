/**
 * Judges a typed answer against a question's list.
 *
 * It takes any of a species' names, but guesses little: an answer that could be several species is handed back, and
 * a misspelling is forgiven only when one letter separates it from one species. Looser matching rewards made-up words.
 */
import { normalise } from '~/lib/data/name-index';
import type { AnswerFile, AnswerRow } from './answers';

/** What a typed answer turned out to be. */
export type Verdict =
  | { kind: 'match'; answer: AnswerRow; isRespelt: boolean }
  /** Names a group ("bat"), or is one letter from several species. */
  | { kind: 'ambiguous' }
  /** A species recorded there that doesn't fit the question. */
  | { kind: 'stray'; name: string }
  | { kind: 'unknown' };

/** Shorter words are a letter away from too many others to guess at. */
const MIN_RESPELT_LENGTH = 5;

/** A name that ends this many others is a group's: "Trout" is one obscure species' only name, but no answer. */
const GROUP_SIZE = 3;

/** Lower case without accents or punctuation, one spelling of grey, and no leading article. */
function fold(text: string): string {
  return normalise(text.replace(/['’‘`]/g, ''))
    .replace(/\bgray/g, 'grey')
    .replace(/^(?:an?|the) (?=.)/, '');
}

/** Without spaces, so "black bird" is "blackbird". */
const squash = (folded: string) => folded.replaceAll(' ', '');

const isNamed = (name: string, typed: string) => squash(fold(name)) === squash(typed);

/** Whether a name ends in the typed words, as "Common Hedgehog" does in "hedgehog". */
const isEnding = (name: string, typed: string) => fold(name).endsWith(` ${typed}`);

/** Whether a name is the typed words and one more, as "Emperor Penguin" is to "emperor". */
const isShortened = (name: string, typed: string) => fold(name).replace(/ \S+$/, '') === typed;

const otherNames = (answer: AnswerRow) => answer[4] ?? [];
const hasMainName = ([, name, scientificName]: AnswerRow, typed: string) =>
  isNamed(name, typed) || isNamed(scientificName, typed);
const hasOtherName = (answer: AnswerRow, typed: string) => otherNames(answer).some((name) => isNamed(name, typed));

const matched = (answer: AnswerRow, isRespelt = false): Verdict => ({ kind: 'match', answer, isRespelt });

/**
 * The species a typed name means, or null when none has it. Lists run most recorded first, so a name several species
 * share goes to the best known.
 */
function judgeSpelling(typed: string, answers: readonly AnswerRow[]): Verdict | null {
  const main = answers.find((answer) => hasMainName(answer, typed));
  const endings = answers.filter((answer) => isEnding(answer[1], typed));
  if (main && endings.length < GROUP_SIZE) return matched(main);

  const likely = answers.filter((answer) => answer === main || hasOtherName(answer, typed) || endings.includes(answer));
  const possible = [
    likely,
    answers.filter((answer) => otherNames(answer).some((name) => isEnding(name, typed))),
    answers.filter((answer) => [answer[1], ...otherNames(answer)].some((name) => isShortened(name, typed))),
  ].find((group) => group.length);
  if (!possible) return null;
  const best = possible[0]!;
  const isBestNamed = best === main || hasOtherName(best, typed);
  return possible.length === 1 || isBestNamed ? matched(best) : { kind: 'ambiguous' };
}

/** Whether one letter added, dropped, changed or swapped with its neighbour turns one word into the other. */
export function isOneSlipApart(first: string, second: string): boolean {
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  if (long.length - short.length > 1) return false;
  let start = 0;
  while (start < short.length && short[start] === long[start]) start++;
  if (long.length > short.length) return short.slice(start) === long.slice(start + 1);
  const isSwap = short[start] === long[start + 1] && short[start + 1] === long[start];
  return (
    short.slice(start + 1) === long.slice(start + 1) || (isSwap && short.slice(start + 2) === long.slice(start + 2))
  );
}

/** The one species a misspelt name is a letter from, if there is only one. Its first letter has to be right. */
function judgeSlip(typed: string, answers: readonly AnswerRow[]): Verdict {
  const word = squash(typed);
  if (word.length < MIN_RESPELT_LENGTH) return { kind: 'unknown' };
  const isClose = (name: string) => {
    const spelt = squash(fold(name));
    return spelt[0] === word[0] && isOneSlipApart(word, spelt);
  };
  const close = answers.filter((answer) => [answer[1], answer[2], ...otherNames(answer)].some(isClose));
  if (!close.length) return { kind: 'unknown' };
  return close.length === 1 ? matched(close[0]!, true) : { kind: 'ambiguous' };
}

/**
 * Judges a typed answer.
 * @param text What the player typed.
 * @param file The question's answers.
 */
export function judgeAnswer(text: string, { answers, strays = [] }: AnswerFile): Verdict {
  const typed = fold(text);
  if (!typed) return { kind: 'unknown' };
  const singular = typed.replace(/s$/, '');
  const spelt = judgeSpelling(typed, answers) ?? judgeSpelling(singular, answers);
  if (spelt) return spelt;
  const stray = strays.find((name) => isNamed(name, typed) || isEnding(name, typed));
  return stray ? { kind: 'stray', name: stray } : judgeSlip(typed, answers);
}
