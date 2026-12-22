/** The species data a pre-rendered page carries, so its About opens on it rather than asking GBIF and Wikipedia again. */
import type { BakedSpeciesPage } from '~/lib/bake/species-pages';

/** The page's JSON script element. */
export const BAKED_SPECIES_ID = 'baked-species';

/** What this page carries on a species, or null when it is not that species' page. */
export function bakedSpecies(speciesKey: number): BakedSpeciesPage | null {
  // Tests load species with no document.
  const json = typeof document === 'undefined' ? null : document.getElementById(BAKED_SPECIES_ID)?.textContent;
  if (!json) return null;
  const page = JSON.parse(json) as BakedSpeciesPage;
  return page.data.key === speciesKey ? page : null;
}
