// @vitest-environment jsdom
/** Analyse's Richness tab in the URL, and moving between Analyse's tabs. */
import { openAddress } from './helpers/stores';

async function loadAt(search: string) {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/richness')),
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/analyse-explore')),
    ...(await import('~/stores/explorer')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/map-filter')),
  };
}

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('the picked hexagon', () => {
  it.each([
    ['?rh=-0.12,51.5,4', [-0.12, 51.5, 4]],
    ['?rh=-0.12,95,4', null],
    ['?rh=-0.12,51.5,9', null],
    ['', null],
  ])('at "%s" is %s', async (search, point) => {
    expect((await loadAt(search)).$richnessHex.get()).toEqual(point);
  });

  it('is rounded for the URL, and shows in place of the groups', async () => {
    const stores = await loadAt('');
    stores.$richnessPicking.set(true);
    stores.pickRichnessHex([-0.123456, 51.500004, 4]);
    expect(stores.$richnessHex.get()).toEqual([-0.1235, 51.5, 4]);
    expect(stores.$richnessPicking.get()).toBe(false);
    await vi.waitFor(() => expect(new URLSearchParams(location.search).get('rh')).toBe('-0.1235,51.5,4'));
    stores.pickRichnessHex(null);
    expect(stores.$richnessHex.get()).toBeNull();
  });
});

describe('Analyse’s tabs', () => {
  it('open on Time series, as links from before the tabs mean it', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    expect(stores.$analyseTab.get()).toBe('series');
    expect(stores.$richnessDrawsMap.get()).toBe(false);
  });

  it('each keep their own choices as you move between them', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    stores.showAnalyseTab('richness');
    expect(stores.$analyseTaxon.get()).toBeNull();
    expect(stores.$richnessDrawsMap.get()).toBe(true);
    stores.pickRichnessGroup('Aves.class.Animalia');
    stores.$richnessSize.set('5');
    stores.showAnalyseTab('richness');
    stores.showAnalyseTab('series');
    expect(stores.$analyseTaxon.get()).toBe(5);
    expect([stores.$richnessGroup.get(), stores.$richnessSize.get()]).toEqual([null, 'auto']);
    stores.showAnalyseTab('richness');
    expect([stores.$richnessGroup.get(), stores.$richnessSize.get()]).toEqual(['Aves.class.Animalia', '5']);
  });

  it('come back as they were after a visit to Explore', async () => {
    const stores = await loadAt('?analyse=1&atab=richness&rg=Aves.class.Animalia');
    stores.setMapMode('explore');
    expect([stores.$analyseTab.get(), stores.$richnessGroup.get()]).toEqual(['series', null]);
    stores.setMapMode('analyse');
    expect([stores.$analyseTab.get(), stores.$richnessGroup.get()]).toEqual(['richness', 'Aves.class.Animalia']);
  });
});

it('opens a group’s hexagon from Explore, where the map is', async () => {
  const stores = await loadAt('?view=-1.50,52.50,5.0');
  stores.openRichness('Aves.class.Animalia', [-1.5, 52.5, 4]);
  expect(stores.$mode.get()).toBe('analyse');
  expect(stores.$analyseTab.get()).toBe('richness');
  expect(stores.$richnessHex.get()).toEqual([-1.5, 52.5, 4]);
  expect(stores.$mapView.get()).toMatchObject({ lng: -1.5, lat: 52.5, zoom: 5 });
  expect(stores.$analysePanelOpen.get()).toBe(true);
  expect(stores.$richnessTakesFocus.get()).toBe(true);
});

it('asks for another try', async () => {
  const stores = await loadAt('');
  stores.retryRichness();
  expect(stores.$richnessAttempt.get()).toBe(1);
});
