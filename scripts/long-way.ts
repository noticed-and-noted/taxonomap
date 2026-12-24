/**
 * Bakes the data The Long Way plays on: `pnpm long-way [journey …]`, or for the board itself
 * `pnpm long-way world <climate.json> <land-50m.json> <land-110m.json>` (see src/lib/long-way/README.md). It asks GBIF
 * for some thousands of map tiles, a few at a time, and keeps them in .cache/long-way, so it can be stopped and run again.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { JOURNEY_BAKES } from './long-way/cast';
import { bakeSpecies, cellMonths, packCells, taxonKeyOf, type BakedSpecies } from './long-way/species';
import { bakeWorld } from './long-way/world';

const OUTPUT_DIR = 'public/data/long-way';

/** Fetches and writes one journey's species. */
async function bakeJourney(name: string): Promise<void> {
  const journey = JOURNEY_BAKES[name];
  if (!journey) throw new Error(`No journey called ${name}`);
  const kin = packCells(await cellMonths(await taxonKeyOf(journey.traveller), journey));
  const species = await Promise.all(
    journey.cast.map(async (entry): Promise<BakedSpecies> => {
      const baked = await bakeSpecies(entry, journey);
      console.log(`${name}: ${entry.english}, ${baked.cells ? baked.cells.split(' ').length : 0} cells`);
      return baked;
    }),
  );
  await writeFile(`${OUTPUT_DIR}/${name}.json`, JSON.stringify({ kin, species }));
}

await mkdir(OUTPUT_DIR, { recursive: true });
const [first, ...rest] = process.argv.slice(2);
if (first === 'world') {
  const [climateFile, landFile, coastFile] = rest as [string, string, string];
  await writeFile(`${OUTPUT_DIR}/world.json`, JSON.stringify(await bakeWorld(climateFile, landFile, coastFile)));
} else {
  for (const name of first ? [first, ...rest] : Object.keys(JOURNEY_BAKES)) await bakeJourney(name);
}
