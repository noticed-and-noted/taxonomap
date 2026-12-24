import type { AnswerFile } from './answers';

/**
 * A question's answers, from this site.
 * @throws When they can't be fetched.
 */
export async function loadAnswers(questionId: string): Promise<AnswerFile> {
  const response = await fetch(`/data/deep-record/${questionId}.json`);
  if (!response.ok) throw new Error(`No answers for ${questionId}: ${response.status}`);
  return (await response.json()) as AnswerFile;
}
