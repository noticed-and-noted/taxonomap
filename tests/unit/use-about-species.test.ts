/** Loading a taxon for About: the data first, the extras as they land, and nothing after it closes. */
import { effectScope } from 'vue';
import { useAboutSpecies } from '~/composables/useAboutSpecies';
import { loadNameIndex } from '~/lib/data/name-index';
import type { UsableSound } from '~/lib/gbif/licence';
import { taxonPhotos } from '~/lib/photos/taxon-photos';
import { taxonSounds } from '~/lib/photos/taxon-sounds';
import { loadSpeciesData, type SpeciesData } from '~/lib/species/data';
import { nameMeaning } from '~/lib/species/etymology';
import { withInatName } from '~/lib/species/inat-name';
import { wikipediaIntro } from '~/lib/species/wikipedia';

vi.mock('~/lib/data/name-index', () => ({ loadNameIndex: vi.fn() }));
vi.mock('~/lib/photos/taxon-photos', () => ({ taxonPhotos: vi.fn() }));
vi.mock('~/lib/photos/taxon-sounds', () => ({ taxonSounds: vi.fn() }));
vi.mock('~/lib/species/data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/species/data')>()),
  loadSpeciesData: vi.fn(),
}));
vi.mock('~/lib/species/etymology', () => ({ nameMeaning: vi.fn() }));
vi.mock('~/lib/species/inat-name', () => ({ withInatName: vi.fn() }));
vi.mock('~/lib/species/wikipedia', () => ({ wikipediaIntro: vi.fn() }));

const ROBIN = {
  key: 1,
  rank: 'SPECIES',
  canonicalName: 'Erithacus rubecula',
  classification: [{ key: 1, name: 'Animalia', rank: 'KINGDOM' }],
} as unknown as SpeciesData;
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
  vi.mocked(withInatName)
    .mockReset()
    .mockImplementation(async (data) => ({ ...data, commonName: 'European Robin' }));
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
  vi.mocked(loadSpeciesData).mockResolvedValue({ ...ROBIN, classification: [] });
  const about = openRobin();
  await settle();
  expect(about.sounds.value).toEqual([]);
  expect(taxonSounds).not.toHaveBeenCalled();
});

it('takes the name index’s name without asking iNaturalist', async () => {
  vi.mocked(loadNameIndex).mockResolvedValue({ get: () => ({ commonName: 'Robin' }) } as never);
  vi.mocked(loadSpeciesData).mockImplementation(async (key, commonName) => ({
    ...ROBIN,
    commonName: commonName!(key)!,
  }));
  const about = openRobin();
  await settle();
  expect(about.data.value?.commonName).toBe('Robin');
  expect(withInatName).not.toHaveBeenCalled();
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
