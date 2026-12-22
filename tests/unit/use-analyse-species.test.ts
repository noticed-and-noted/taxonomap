/** The Analyse window's species names, with GBIF and iNaturalist stubbed. */
import { effectScope, nextTick, ref } from 'vue';

const getSpecies = vi.fn();
const photosForTaxon = vi.fn();

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getSpecies: (...args: unknown[]) => getSpecies(...args),
}));
vi.mock('~/lib/species/groups', () => ({ photosForTaxon: (...args: unknown[]) => photosForTaxon(...args) }));

const { GbifNotFoundError } = await import('~/lib/gbif');
const { useAnalyseSpecies } = await import('~/composables/useAnalyseSpecies');

const BARN_SWALLOW = 9515886;
const OTHER = 123;

async function settle() {
  for (let tick = 0; tick < 5; tick++) await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function names(key: number | null) {
  const speciesKey = ref(key);
  const scope = effectScope();
  const species = scope.run(() => useAnalyseSpecies(speciesKey))!;
  return { speciesKey, species, scope };
}

beforeEach(() => {
  getSpecies.mockReset();
  photosForTaxon.mockReset();
});

describe('useAnalyseSpecies', () => {
  it('names a starting species from the list, without asking GBIF', async () => {
    photosForTaxon.mockResolvedValue({ commonNames: new Map() });
    const { species, scope } = names(BARN_SWALLOW);
    await settle();
    expect(getSpecies).not.toHaveBeenCalled();
    expect(species.commonName.value).toBe('Barn swallow');
    expect(species.scientificName.value).toBe('Hirundo rustica');
    scope.stop();
  });

  it('names another taxon from GBIF, preferring iNaturalist’s common name', async () => {
    getSpecies.mockResolvedValue({ rank: 'GENUS', canonicalName: 'Vulpes', vernacularName: 'Foxes' });
    photosForTaxon.mockResolvedValue({ commonNames: new Map([[OTHER, 'True foxes']]) });
    const { species, scope } = names(OTHER);
    await settle();
    expect(photosForTaxon).toHaveBeenCalledWith({ key: OTHER, rank: 'GENUS' }, expect.any(AbortSignal));
    expect(species.commonName.value).toBe('True foxes');
    expect(species.scientificName.value).toBe('Vulpes');
    scope.stop();
  });

  it('says when GBIF has no such taxon, and guesses a species when the lookup fails otherwise', async () => {
    getSpecies.mockRejectedValueOnce(new GbifNotFoundError('/species/123', 404, 'missing'));
    const { species, speciesKey, scope } = names(OTHER);
    await settle();
    expect(species.isMissing.value).toBe(true);
    expect(species.scientificName.value).toBe(`Species ${OTHER}`);
    expect(photosForTaxon).not.toHaveBeenCalled();

    getSpecies.mockRejectedValueOnce(new Error('offline'));
    photosForTaxon.mockRejectedValue(new Error('offline'));
    speciesKey.value = OTHER + 1;
    await settle();
    expect(species.isMissing.value).toBe(false);
    expect(photosForTaxon).toHaveBeenCalledWith({ key: OTHER + 1, rank: 'SPECIES' }, expect.any(AbortSignal));
    expect(species.commonName.value).toBeUndefined();
    scope.stop();
  });

  it('drops answers for a taxon no longer picked, and looks up nothing with none', async () => {
    let releaseUsage: (usage: object) => void = () => {};
    getSpecies.mockReturnValue(new Promise((resolve) => (releaseUsage = resolve)));
    const { species, speciesKey, scope } = names(OTHER);
    await settle();
    speciesKey.value = null;
    releaseUsage({ rank: 'SPECIES', canonicalName: 'Late' });
    await settle();
    expect(photosForTaxon).not.toHaveBeenCalled();

    let releasePhotos: (photos: object) => void = () => {};
    photosForTaxon.mockReturnValue(new Promise((resolve) => (releasePhotos = resolve)));
    speciesKey.value = BARN_SWALLOW;
    await settle();
    speciesKey.value = null;
    releasePhotos({ commonNames: new Map([[BARN_SWALLOW, 'Late name']]) });
    await settle();
    expect(species.commonName.value).toBeUndefined();
    scope.stop();
  });
});
