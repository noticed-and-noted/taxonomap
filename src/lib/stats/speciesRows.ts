/** Names and photos for the Stats tab's short species lists. */
import type { KeyedCount } from '~/lib/gbif';
import type { LeadPhotos } from '~/lib/photos/taxon-photos';
import { photosForKeys, resolveNames, topSpecies, type SpeciesRow } from '~/lib/species/groups';

/** A row with its lead photo, and the names the photo lookup found where the row had none. */
function withPhotoDetails(row: SpeciesRow, photos: LeadPhotos): SpeciesRow {
  const { unnamed, ...named } = row;
  const photoName = photos.names.get(row.key);
  const commonName = row.commonName ?? photos.commonNames.get(row.key);
  const image = photos.images.get(row.key);
  return {
    ...named,
    ...(unnamed && (photoName ? { scientificName: photoName } : { unnamed })),
    ...(commonName && { commonName }),
    ...(image && { image }),
  };
}

/**
 * Species rows for keys and record counts: named from the baked index, then given each species' lead photo, whose
 * lookup also names any species the index lacked. The lists are short, so every row is looked up at once.
 */
export async function speciesRows(species: readonly KeyedCount[], signal?: AbortSignal): Promise<SpeciesRow[]> {
  if (!species.length) return [];
  const known = species.map(({ key, records }) => ({ name: String(key), count: records }));
  const rows = await topSpecies({}, { known, ...(signal && { signal }) });
  const photos = await photosForKeys(
    rows.map((row) => row.key),
    signal,
  );
  const detailed = rows.map((row) => withPhotoDetails(row, photos));
  return nameTheRest(detailed, signal);
}

/** Names the rows neither the index nor the photo lookup could, from GBIF's own records of them. */
async function nameTheRest(rows: SpeciesRow[], signal?: AbortSignal): Promise<SpeciesRow[]> {
  const unnamedKeys = rows.filter((row) => row.unnamed).map((row) => row.key);
  if (!unnamedKeys.length) return rows;
  const names = await resolveNames(unnamedKeys, signal);
  return rows.map((row) => {
    const name = names.get(row.key);
    if (!row.unnamed || !name) return row;
    const { unnamed: _named, ...rest } = row;
    return { ...rest, scientificName: name };
  });
}
