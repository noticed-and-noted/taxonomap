import type { APIRoute } from 'astro';
import type { AnswerFile } from '~/lib/deep-record/answers';
import { QUESTIONS } from '~/lib/deep-record/questions';

const FILES = import.meta.glob<AnswerFile>('/src/data/deep-record/*.json', { import: 'default' });

/** One file for each Deep Record question. */
export function getStaticPaths() {
  return QUESTIONS.map(({ id }) => ({ params: { question: id } }));
}

/** A question's answers as JSON, fetched when a dive reaches it. */
export const GET: APIRoute = async ({ params }) =>
  Response.json(await FILES[`/src/data/deep-record/${params['question']}.json`]!());
