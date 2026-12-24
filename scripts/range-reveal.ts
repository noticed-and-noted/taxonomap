/**
 * Rebuild src/data/range-reveal/puzzles.json: `pnpm range-reveal`.
 *
 * Looks up each species in answers.csv on GBIF, in the file's order, for what the game's clues need. Run it after
 * changing the list, or now and then to bring the counts up to date.
 */
import { readFile, writeFile } from 'node:fs/promises';
import pLimit from 'p-limit';

import { getSpecies, http, monthCounts, occurrenceFacets, type NameUsage } from '~/lib/gbif/server';
import { LINEAGE_RANKS, type Puzzle } from '~/lib/range-reveal/puzzles';

const ANSWERS_FILE = 'src/data/range-reveal/answers.csv';
const OUTPUT_FILE = 'src/data/range-reveal/puzzles.json';
const COUNTRIES_KEPT = 3;
const FACET_LIMIT = 12;
/** Fewer mapped records than this make too faint a map to play. */
const MIN_RECORDS = 400;
const SHARE_DECIMALS = 3;
const CONCURRENCY = 3;

const roundShare = (share: number) => Number(share.toFixed(SHARE_DECIMALS));

/** The accepted GBIF key of a scientific name. */
async function matchKey(scientificName: string): Promise<number> {
  const match = await http().getJson<{ usageKey?: number; acceptedUsageKey?: number }>('/v1/species/match', {
    name: scientificName,
    strict: true,
  });
  const key = match.acceptedUsageKey ?? match.usageKey;
  if (!key) throw new Error(`GBIF has no match for ${scientificName}`);
  return key;
}

/** A species' groups from kingdom to genus. */
function lineageOf(usage: NameUsage): Puzzle['lineage'] {
  return LINEAGE_RANKS.map((rank) => {
    const [key, name] = [usage[`${rank}Key`], usage[rank]];
    return key && name ? { key, name } : null;
  });
}

/** One line of the list as a puzzle. */
async function toPuzzle(line: string): Promise<Puzzle> {
  const [scientificName = '', commonName = ''] = line.split(',');
  const key = await matchKey(scientificName);
  const [usage, { count, facets }] = await Promise.all([
    getSpecies(key),
    occurrenceFacets({ taxonKey: key, georeferenced: true }, ['month', 'country'], { facetLimit: FACET_LIMIT }),
  ]);
  if (count < MIN_RECORDS) throw new Error(`${commonName} has only ${count} mapped records`);
  const months = monthCounts(facets['month'] ?? []);
  const busiest = Math.max(...months);
  return {
    key,
    commonName,
    scientificName: usage.canonicalName ?? scientificName,
    lineage: lineageOf(usage),
    records: count,
    month: months.indexOf(busiest) + 1,
    monthShare: roundShare(busiest / months.reduce((total, month) => total + month, 0)),
    countries: (facets['country'] ?? [])
      .slice(0, COUNTRIES_KEPT)
      .map(({ name, count: records }) => [name, roundShare(records / count)]),
  };
}

const [, ...lines] = (await readFile(ANSWERS_FILE, 'utf8')).trim().split('\n');
const limit = pLimit(CONCURRENCY);
const puzzles = await Promise.all(lines.map((line) => limit(() => toPuzzle(line))));
const repeated = puzzles.filter((puzzle, index) => puzzles.findIndex(({ key }) => key === puzzle.key) !== index);
if (repeated.length) throw new Error(`Listed twice: ${repeated.map(({ commonName }) => commonName).join(', ')}`);
await writeFile(OUTPUT_FILE, `[\n${puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n')}\n]\n`);
console.log(`Wrote ${puzzles.length} puzzles to ${OUTPUT_FILE}`);
