/**
 * Bakes what Rewild plays on into public/data/rewild: `pnpm rewild [valley …]` (see src/lib/rewild/README.md). Answers
 * are kept in .cache/rewild, so it can be stopped and run again; delete that folder to ask afresh.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import type { ValleyId, Wildlife } from '~/lib/rewild/types';
import { VALLEYS, valleyOf } from '~/lib/rewild/valleys';
import { CASTS } from './rewild/cast';
import { bakeShape } from './rewild/shapes';
import { bakeSpecies } from './rewild/species';

const OUTPUT_DIR = 'public/data/rewild';

/** Fetches and writes one valley. */
async function bakeValley(id: ValleyId): Promise<void> {
  const [valley, cast] = [valleyOf(id), CASTS[id]];
  const species = await Promise.all(cast.map((entry) => bakeSpecies(entry, cast, valley)));
  const shapes = await Promise.all(cast.map(bakeShape));
  const links = species.flatMap(({ backing }) => backing);
  const count = (wanted: string) => links.filter((backing) => backing === wanted).length;
  console.log(
    `${id}: ${links.length} feeding links, ${count('species')} recorded, ${count('relative')} between relatives, ${count('none')} unbacked`,
  );
  const wildlife: Wildlife = { species, shapes };
  await writeFile(`${OUTPUT_DIR}/${id}.json`, JSON.stringify(wildlife));
}

await mkdir(OUTPUT_DIR, { recursive: true });
const wanted = process.argv.slice(2) as ValleyId[];
await Promise.all((wanted.length ? wanted : VALLEYS.map(({ id }) => id)).map(bakeValley));
