/**
 * Rebuild Deep Record's answer lists: `pnpm deep-record [question-id…]`, every question by default.
 *
 * Each list is one GBIF facet request, then two cached lookups per species for its names. Species the app's
 * search index names (`pnpm bake`) keep that name; without a bake, GBIF's English names stand in.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pLimit from 'p-limit';

import { bakedCommonNames } from '~/lib/bake';
import { isoDate } from '~/lib/dates';
import { COUNTED_BASIS, FIRST_YEAR, MIN_RECORDS, type AnswerFile, type AnswerRow } from '~/lib/deep-record/answers';
import { QUESTIONS, type Question } from '~/lib/deep-record/questions';
import { allFacetCounts, getSpecies, getVernacularNames } from '~/lib/gbif/server';
import { englishName, otherEnglishNames } from '~/lib/species/names';

const OUTPUT_DIR = 'src/data/deep-record';
const LOOKUP_CONCURRENCY = 5;
const OTHER_NAMES_PER_ANSWER = 8;

/** Names to show in place of the index's, where that one is misleading here; the index's still counts as an answer. */
const NAMES: Readonly<Record<number, string>> = {
  1913328: 'Heath Fritillary',
  1931779: 'Black Hairstreak',
  5219019: 'Stoat',
  5219173: 'Wolf, dog or dingo',
  7633472: 'Silver-spotted Skipper',
  7712938: 'White Admiral',
  7964291: 'Wildcat',
};

/** Extra names to accept where GBIF lists none that players would type. */
const EXTRA_NAMES: Readonly<Record<number, readonly string[]>> = {
  5219173: ['Dog', 'Wolf', 'Grey Wolf', 'Dingo'],
};

/** Whether a name stands for a hybrid ("Anser anser x Branta canadensis", "Orchis ×angusticruris") or an unnamed species ("Canis spec"). */
const isNotSpecies = (scientificName: string) => /×| (?:x|hybrid|spec)(?: |$)/.test(scientificName);

const today = new Date();
const limit = pLimit(LOOKUP_CONCURRENCY);
const indexedName = await bakedCommonNames();

/** One species with its names, or null for a hybrid or an unnamed species. */
async function answerRow(key: number, records: number): Promise<AnswerRow | null> {
  const [usage, vernaculars] = await Promise.all([getSpecies(key), getVernacularNames(key)]);
  // Only the full name marks a hybrid of two species.
  if (isNotSpecies(usage.scientificName)) return null;
  const scientificName = usage.canonicalName ?? usage.scientificName;
  const usualName = indexedName(key) ?? englishName(vernaculars.results, key);
  const name = NAMES[key] ?? usualName;
  const others = new Set([
    ...(EXTRA_NAMES[key] ?? []),
    ...(usualName && usualName !== name ? [usualName] : []),
    ...otherEnglishNames(vernaculars.results, OTHER_NAMES_PER_ANSWER, key, usualName),
  ]);
  const row: AnswerRow = [key, name ?? scientificName, scientificName, records];
  if (others.size) row.push([...others]);
  return row;
}

/** Every species with enough records to answer the question, its strays included, most recorded first. */
async function candidates(question: Question): Promise<AnswerRow[]> {
  const counts = await allFacetCounts(
    {
      taxonKeys: question.taxa,
      country: question.country,
      year: [FIRST_YEAR, today.getFullYear()],
      basisOfRecord: COUNTED_BASIS,
      georeferenced: true,
      isDetected: true,
    },
    'speciesKey',
  );
  const recorded = counts.filter(({ count }) => count >= MIN_RECORDS);
  const rows = await Promise.all(recorded.map(({ name, count }) => limit(() => answerRow(Number(name), count))));
  return rows.filter((row) => row !== null);
}

/** Writes a question's list, one answer to a line so a rebuild's changes can be read. */
async function saveAnswers(question: Question): Promise<void> {
  const strayKeys = new Set(question.strays);
  const rows = await candidates(question);
  const answers = rows.filter(([key]) => !strayKeys.has(key));
  const strays = rows.filter(([key]) => strayKeys.has(key)).map(([, name]) => name);
  const file: AnswerFile = { counted: isoDate(today), answers, ...(strays.length && { strays }) };
  const lines = answers.map((row) => `    ${JSON.stringify(row)}`).join(',\n');
  const strayLine = file.strays ? `,\n  "strays": ${JSON.stringify(file.strays)}` : '';
  const text = `{\n  "counted": "${file.counted}",\n  "answers": [\n${lines}\n  ]${strayLine}\n}\n`;
  await writeFile(join(OUTPUT_DIR, `${question.id}.json`), text);
  console.log(`${question.id}: ${answers.length} answers, ${strays.length} strays`);
}

const requested = process.argv.slice(2);
const chosen = requested.length ? QUESTIONS.filter(({ id }) => requested.includes(id)) : QUESTIONS;
await mkdir(OUTPUT_DIR, { recursive: true });
for (const question of chosen) await saveAnswers(question);
