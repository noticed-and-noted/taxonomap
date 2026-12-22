/**
 * Countries a species was introduced to, and those where it is invasive, from the GRIIS Country Compendium baked into
 * `src/data/griis/` (see the README beside it). The table loads on first use, as its own file, so only the pages that
 * show a range pay for it.
 */

/** ISO country codes, each sorted and without duplicates. Invasive countries are also introduced. */
export interface IntroducedRange {
  introduced: string[];
  invasive: string[];
}

/** GBIF key → [introduced codes, invasive codes], each space-separated, as baked. */
type IntroducedTable = Readonly<Record<string, readonly [string, string]>>;

let table: Promise<IntroducedTable> | undefined;

/** The table, loaded once; a failed load is forgotten, so the next call tries again. */
function loadTable() {
  table ??= import('~/data/griis/griis.json')
    .then((module) => module.default as unknown as IntroducedTable)
    .catch((error: unknown) => {
      table = undefined;
      throw error;
    });
  return table;
}

const codesOf = (joined: string) => (joined ? joined.split(' ') : []);

/** A species' introduced range, or null when GRIIS lists it nowhere. */
export async function introducedRange(key: number): Promise<IntroducedRange | null> {
  const entry = (await loadTable())[String(key)];
  if (!entry) return null;
  return { introduced: codesOf(entry[0]), invasive: codesOf(entry[1]) };
}
