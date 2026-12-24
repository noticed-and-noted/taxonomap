/**
 * Writes Mystery Hex's puzzles from the candidates `scripts/mystery-hex.ts` found and the clues chosen in
 * `mystery-hex-places.ts`. `pnpm tsx scripts/mystery-hex-build.ts <candidates.json>`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import type { Clue, Puzzle } from '~/lib/mystery-hex/puzzles';
import { PUZZLE_PLACES, type PuzzlePlace } from './mystery-hex-places';

const OUTPUT = 'src/data/mystery-hex/puzzles.json';
/** The places are listed by continent, so a step this long puts each day's far from the last. It shares no factor with their number. */
const DAILY_STEP = 47;

interface PlaceCandidates {
  name: string;
  centre: [number, number];
  ring: [number, number][];
  candidates: Clue[];
}

/** Four decimals: about 10 m on the ground, and a hundredth of a percent of a share. */
const rounded = (value: number) => Number(value.toFixed(4));

const candidatesFile = process.argv[2];
if (!candidatesFile) throw new Error('Say which file holds the candidates');
const found = JSON.parse(await readFile(candidatesFile, 'utf8')) as PlaceCandidates[];

/** A place's animal by name; where two species share the name, the one with more records. */
function clueNamed(name: string, { name: place, candidates }: PlaceCandidates): Clue {
  const [clue] = candidates
    .filter((candidate) => candidate.name === name)
    .sort((left, right) => right.records - left.records);
  if (!clue) throw new Error(`No ${name} at ${place}`);
  return { key: clue.key, name, records: clue.records, share: rounded(clue.share) };
}

function puzzleAt({ name, region, clues }: PuzzlePlace): Puzzle {
  const place = found.find((candidate) => candidate.name === name);
  if (!place) throw new Error(`No candidates for ${name}`);
  return {
    name,
    region,
    centre: [rounded(place.centre[0]), rounded(place.centre[1])],
    ring: place.ring.map(([lng, lat]) => [rounded(lng), rounded(lat)]),
    clues: clues.map((clue) => clueNamed(clue, place)).sort((left, right) => left.share - right.share),
  };
}

const count = PUZZLE_PLACES.length;
const puzzles = PUZZLE_PLACES.map((_place, day) => puzzleAt(PUZZLE_PLACES[(day * DAILY_STEP) % count]!));
if (new Set(puzzles.map(({ name }) => name)).size !== count)
  throw new Error(`DAILY_STEP skips places: it must share no factor with ${count}`);
await writeFile(OUTPUT, `[\n${puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n')}\n]\n`);
