import { inatNames, type PhotoTaxon } from '~/lib/photos/taxon-photos';

/**
 * iNaturalist's name for a taxon the name index doesn't name. The page's photo gallery matches the
 * taxon to iNaturalist anyway and shares this match, so it costs no extra request.
 * @returns The name, or null when iNaturalist has none or fails.
 */
export async function inatNameOf({ key, rank }: PhotoTaxon): Promise<string | null> {
  const names = await inatNames([{ key, rank }]).catch(() => null);
  return names?.get(key) ?? null;
}
