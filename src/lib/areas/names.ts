/** Names for the species a comparison lists, which come from GBIF as keys alone. */
import type { FacetCount } from '~/lib/gbif';
import { resolveNames, topSpecies, type SpeciesRow } from '~/lib/species/groups';

/** Species rows with their names: from the app's own index, then a look-up for each it lacks. */
export async function namedSpecies(counts: readonly FacetCount[], signal: AbortSignal): Promise<SpeciesRow[]> {
  const rows = await topSpecies({}, { known: counts, signal });
  const names = await resolveNames(
    rows.filter((row) => row.unnamed).map((row) => row.key),
    signal,
  );
  return rows.map((row) => ({ ...row, scientificName: names.get(row.key) ?? row.scientificName }));
}
