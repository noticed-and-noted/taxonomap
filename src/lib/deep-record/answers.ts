/** The answer lists behind Deep Record's questions, as `pnpm deep-record` saves them. */
import type { BasisOfRecord } from '~/lib/gbif/types';

/** Records before this year are left out, so a species counts by how often it is seen now. */
export const FIRST_YEAR = 1990;

/** Kinds of record that count: everything but fossils and living specimens (zoos and gardens). */
export const COUNTED_BASIS: readonly BasisOfRecord[] = [
  'HUMAN_OBSERVATION',
  'MACHINE_OBSERVATION',
  'MATERIAL_CITATION',
  'MATERIAL_SAMPLE',
  'OBSERVATION',
  'OCCURRENCE',
  'PRESERVED_SPECIMEN',
];

/** Fewest records an answer needs: below this, mistakes outnumber real finds. */
export const MIN_RECORDS = 20;

/** An answer: [GBIF key, name shown, scientific name, records, other English names?]. */
export type AnswerRow = [number, string, string, number, string[]?];

/** src/data/deep-record/{id}.json, served to the browser as /data/deep-record/{id}.json. */
export interface AnswerFile {
  /** The day the records were counted, YYYY-MM-DD. */
  counted: string;
  /** Most recorded first. */
  answers: AnswerRow[];
  /** Names of species recorded there that don't fit, so the game can say why they don't count. */
  strays?: string[];
}
