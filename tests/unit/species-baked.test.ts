// @vitest-environment jsdom
/** A pre-rendered page's own species data, which spares its About asking GBIF and Wikipedia. */
import { getSpecies } from '~/lib/gbif';
import { BAKED_SPECIES_ID } from '~/lib/species/baked';
import { loadSpeciesData } from '~/lib/species/data';
import { loadLiveIntro, loadLiveSpecies, loadLiveTaxon } from '~/lib/species/live';
import { wikipediaIntro } from '~/lib/species/wikipedia';

vi.mock('~/lib/data/name-index', () => ({ loadNameIndex: async () => null }));
vi.mock('~/lib/gbif', () => ({
  getSpecies: vi.fn(async (key: number) => ({ key, scientificName: 'Alpha beta', rank: 'SPECIES' })),
}));
vi.mock('~/lib/species/data', () => ({
  classificationOf: () => [],
  loadSpeciesData: vi.fn(async (key: number) => ({ key, isLive: true })),
}));
vi.mock('~/lib/species/inat-name', () => ({ inatNameOf: async () => null }));
vi.mock('~/lib/species/wikipedia', () => ({ wikipediaIntro: vi.fn(async () => LIVE_INTRO) }));

const LIVE_INTRO = { title: 'Live', url: 'https://en.wikipedia.org/wiki/Live', paragraphs: [] };
const BAKED_INTRO = { ...LIVE_INTRO, title: 'Baked' };

function carry(page: object) {
  document.body.innerHTML = `<script type="application/json" id="${BAKED_SPECIES_ID}">${JSON.stringify(page)}</script>`;
}

beforeEach(() => vi.clearAllMocks());

it('is used for the page’s own species', async () => {
  carry({ data: { key: 1 }, intro: BAKED_INTRO });
  expect(await loadLiveSpecies(1)).toEqual({ key: 1 });
  expect(await loadLiveTaxon(1)).toEqual({ key: 1 });
  expect(await loadLiveIntro(1)).toEqual(BAKED_INTRO);
  expect(getSpecies).not.toHaveBeenCalled();
  expect(loadSpeciesData).not.toHaveBeenCalled();
  expect(wikipediaIntro).not.toHaveBeenCalled();
});

it('leaves other species, and an intro the bake lacks, to be asked for', async () => {
  carry({ data: { key: 1 }, intro: null });
  expect(await loadLiveSpecies(2)).toMatchObject({ isLive: true });
  expect(await loadLiveTaxon(2)).toMatchObject({ key: 2, canonicalName: 'Alpha beta' });
  expect(await loadLiveIntro(1)).toEqual(LIVE_INTRO);
});

it('is missing from every other page', async () => {
  document.body.innerHTML = '';
  expect(await loadLiveSpecies(1)).toMatchObject({ isLive: true });
});
