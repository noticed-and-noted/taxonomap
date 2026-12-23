/** Loading a taxon for About: the data first, the extras as they land, and nothing after it closes. */
import { effectScope } from 'vue';
import { useAboutSpecies } from '~/composables/useAboutSpecies';
import { loadNameIndex } from '~/lib/data/name-index';
import { GbifNotFoundError, getSpecies, type NameUsage, type UsableImage } from '~/lib/gbif';
import type { UsableSound } from '~/lib/gbif/licence';
import { taxonPhotos } from '~/lib/photos/taxon-photos';
import { taxonSounds } from '~/lib/photos/taxon-sounds';
import { loadSpeciesData, type SpeciesData } from '~/lib/species/data';
import { nameMeaning } from '~/lib/species/etymology';
import { inatNameOf } from '~/lib/species/inat-name';
import { wikipediaIntro } from '~/lib/species/wikipedia';

vi.mock('~/lib/data/name-index', () => ({ loadNameIndex: vi.fn() }));
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getSpecies: vi.fn(),
}));
vi.mock('~/lib/photos/taxon-photos', () => ({ taxonPhotos: vi.fn() }));
vi.mock('~/lib/photos/taxon-sounds', () => ({ taxonSounds: vi.fn() }));
vi.mock('~/lib/species/data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/species/data')>()),
  loadSpeciesData: vi.fn(),
}));
vi.mock('~/lib/species/etymology', () => ({ nameMeaning: vi.fn() }));
vi.mock('~/lib/species/inat-name', () => ({ inatNameOf: vi.fn() }));
vi.mock('~/lib/species/wikipedia', () => ({ wikipediaIntro: vi.fn() }));

const ROBIN = {
  key: 1,
  rank: 'SPECIES',
  canonicalName: 'Erithacus rubecula',
  classification: [{ key: 1, name: 'Animalia', rank: 'KINGDOM' }],
} as unknown as SpeciesData;
const ROBIN_USAGE = {
  key: 1,
  rank: 'SPECIES',
  scientificName: 'Erithacus rubecula (Linnaeus, 1758)',
  canonicalName: 'Erithacus rubecula',
  kingdomKey: 1,
  kingdom: 'Animalia',
} as NameUsage;
const photo = (id: number) => ({ url: `https://photos.example/${id}.jpg` }) as UsableImage;
const SONG: UsableSound = { url: 'https://sounds.example/1.wav', licence: 'CC-BY' };
const INTRO = { title: 'Robin', url: 'https://en.wikipedia.org/wiki/Robin', paragraphs: ['A bird.'] };
const settle = () => new Promise((resolve) => setTimeout(resolve));

/** About on the robin, and the scope it lives in. */
function openRobin() {
  const scope = effectScope();
  return { scope, ...scope.run(() => useAboutSpecies(1))! };
}

beforeEach(() => {
  vi.mocked(loadNameIndex).mockReset().mockResolvedValue(null);
  vi.mocked(loadSpeciesData).mockReset().mockResolvedValue(ROBIN);
  vi.mocked(getSpecies).mockReset().mockResolvedValue(ROBIN_USAGE);
  vi.mocked(inatNameOf).mockReset().mockResolvedValue('European Robin');
  vi.mocked(wikipediaIntro).mockReset().mockResolvedValue(INTRO);
  vi.mocked(taxonPhotos).mockReset().mockResolvedValue([]);
  vi.mocked(taxonSounds).mockReset().mockResolvedValue([SONG]);
  vi.mocked(nameMeaning).mockReset().mockResolvedValue([]);
});

it('loads the data with iNaturalist’s name, then the extras', async () => {
  const about = openRobin();
  expect(about.isIntroLoading.value).toBe(true);
  expect(about.photos.value).toBeNull();
  await settle();
  expect(about.data.value?.commonName).toBe('European Robin');
  expect(about.intro.value).toEqual(INTRO);
  expect(about.isIntroLoading.value).toBe(false);
  expect(about.photos.value).toEqual([]);
  expect(about.sounds.value).toEqual([SONG]);
  expect(about.nameParts.value).toEqual([]);
});

it('looks up no sounds for a plant', async () => {
  vi.mocked(getSpecies).mockResolvedValue({ ...ROBIN_USAGE, kingdomKey: 6, kingdom: 'Plantae' });
  const about = openRobin();
  await settle();
  expect(about.sounds.value).toEqual([]);
  expect(taxonSounds).not.toHaveBeenCalled();
});

it('takes the name index’s name without asking iNaturalist', async () => {
  vi.mocked(loadNameIndex).mockResolvedValue({ get: () => ({ commonName: 'Robin' }) } as never);
  vi.mocked(loadSpeciesData).mockImplementation(async (key, commonNames) => ({
    ...ROBIN,
    commonName: (await commonNames!)(key)!,
  }));
  const about = openRobin();
  await settle();
  expect(about.data.value?.commonName).toBe('Robin');
  expect(inatNameOf).not.toHaveBeenCalled();
});

it('leaves out extras that fail', async () => {
  for (const lookup of [wikipediaIntro, taxonPhotos, taxonSounds, nameMeaning])
    vi.mocked(lookup).mockRejectedValue(new Error('offline'));
  const about = openRobin();
  await settle();
  expect(about.error.value).toBeNull();
  expect(about.intro.value).toBeNull();
  expect(about.photos.value).toEqual([]);
  expect(about.sounds.value).toEqual([]);
  expect(about.nameParts.value).toBeNull();
});

it('says when the data fails, and loads it on another try', async () => {
  vi.mocked(loadSpeciesData).mockRejectedValueOnce(new Error('offline'));
  const about = openRobin();
  await settle();
  expect(about.error.value).toBe('unknown');
  about.reload();
  await settle();
  expect(about.error.value).toBeNull();
  expect(about.data.value?.key).toBe(1);
});

it('looks up the photos, sounds and name without waiting for the counts', async () => {
  vi.mocked(loadSpeciesData).mockReturnValue(new Promise(() => {}));
  vi.mocked(taxonPhotos).mockResolvedValue([photo(1)]);
  const about = openRobin();
  await settle();
  expect(about.data.value).toBeNull();
  expect(about.photos.value).toEqual([photo(1)]);
  expect(about.sounds.value).toEqual([SONG]);
  expect(nameMeaning).toHaveBeenCalledWith('Erithacus rubecula');
  expect(inatNameOf).toHaveBeenCalledOnce();
});

it('shows the first photos once there are enough to fill the top, then the rest', async () => {
  const curated = [1, 2, 3, 4, 5].map(photo);
  let land!: (photos: UsableImage[]) => void;
  let hearPhotos!: (photos: UsableImage[]) => void;
  vi.mocked(taxonPhotos).mockImplementation((_taxon, options) => {
    hearPhotos = options!.onPhotos!;
    return new Promise((resolve) => (land = resolve));
  });
  const about = openRobin();
  await settle();
  hearPhotos(curated.slice(0, 4));
  expect(about.photos.value).toBeNull();
  hearPhotos(curated);
  expect(about.photos.value).toEqual(curated);
  land([...curated, photo(6)]);
  await settle();
  expect(about.photos.value).toHaveLength(6);
});

it('looks up no extras for a taxon GBIF does not have, and says so', async () => {
  const missing = new GbifNotFoundError('/v1/species/1', 404, '');
  vi.mocked(getSpecies).mockRejectedValue(missing);
  vi.mocked(loadSpeciesData).mockRejectedValue(missing);
  const about = openRobin();
  await settle();
  expect(about.error.value).toBe('not-found');
  expect(taxonPhotos).not.toHaveBeenCalled();
});

it('ignores whatever lands after it closes', async () => {
  const closedEarly = openRobin();
  closedEarly.scope.stop();
  await settle();
  expect(closedEarly.data.value).toBeNull();
  expect(closedEarly.intro.value).toBeNull();

  let land!: () => void;
  const landing = new Promise<void>((resolve) => (land = resolve));
  vi.mocked(taxonPhotos).mockReturnValue(landing.then(() => []));
  vi.mocked(taxonSounds).mockReturnValue(landing.then(() => [SONG]));
  vi.mocked(nameMeaning).mockReturnValue(landing.then(() => []));
  const closedLate = openRobin();
  await settle();
  closedLate.scope.stop();
  land();
  await settle();
  expect(closedLate.photos.value).toBeNull();
  expect(closedLate.sounds.value).toBeNull();
  expect(closedLate.nameParts.value).toBeNull();
});
