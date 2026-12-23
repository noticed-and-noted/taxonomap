// @vitest-environment jsdom
/** The map page's mode: how it reads from the URL and how switching resets the other modes. */
import { openAddress } from './helpers/stores';

async function loadModeStores(search = '') {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/explorer')),
    ...(await import('~/stores/near')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/filters')),
    ...(await import('~/stores/map-messages')),
    ...(await import('~/stores/analyse')),
    ...(await import('~/lib/filter-groups')),
  };
}

describe('map mode', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  it('reads the mode from the URL, keeping old Near me links', async () => {
    expect((await loadModeStores('')).$mode.get()).toBe('explore');
    expect((await loadModeStores('?near=1')).$mode.get()).toBe('near');
    expect((await loadModeStores('?analyse=1')).$mode.get()).toBe('analyse');
    expect((await loadModeStores('?areas=1')).$mode.get()).toBe('areas');
    expect((await loadModeStores('?near=1&analyse=1')).$mode.get()).toBe('near');
  });

  it('leaving Near me drops its location, radius and record total', async () => {
    const loaded = await loadModeStores('?near=1&at=51.5,-0.1&r=10');
    loaded.$nearTotal.set(1204);
    loaded.$nearPanelOpen.set(false);
    loaded.setMapMode('analyse');
    expect(loaded.$nearTotal.get()).toBeNull();
    expect(loaded.$nearPanelOpen.get()).toBe(true);
    expect(loaded.$mode.get()).toBe('analyse');
    expect(loaded.$nearAt.get()).toBeNull();
    expect(loaded.$nearRadius.get()).toBe(loaded.DEFAULT_RADIUS_KM);
  });

  it('entering another mode closes the selected cell and its panel', async () => {
    const loaded = await loadModeStores('?hex=1.5,2.25,7&panel=hex');
    loaded.setMapMode('near');
    expect(loaded.$selectedHex.get()).toBeNull();
    expect(loaded.$panel.get()).toBe('none');
    expect(loaded.$nearMode.get()).toBe(true);
  });

  it('coming back to Explore opens its results beside the map', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    const loaded = await loadModeStores('?analyse=1');
    loaded.setMapMode('explore');
    expect(loaded.$panel.get()).toBe('results');
  });

  it('keeps the Explore results closed on phones, where they would cover the map', async () => {
    const loaded = await loadModeStores('?near=1');
    loaded.setMapMode('explore');
    expect(loaded.$panel.get()).toBe('none');
  });

  it('going back to Explore clears both other modes', async () => {
    const loaded = await loadModeStores('?analyse=1');
    loaded.$analysePanelOpen.set(false);
    loaded.setMapMode('explore');
    expect(loaded.$analysePanelOpen.get()).toBe(true);
    expect(loaded.$analyseMode.get()).toBe(false);
    expect(loaded.$nearMode.get()).toBe(false);
  });

  it('entering Analyse clears every filter and closes a filter flyout it does not offer', async () => {
    const loaded = await loadModeStores('?taxon=212&uncert=100');
    loaded.$railOpen.set('what');
    loaded.setMapMode('analyse');
    expect(loaded.$occurrenceFilter.get()).toEqual({});
    expect(loaded.$railOpen.get()).toBeNull();
  });

  it('keeps an offered flyout open on the way into Analyse', async () => {
    const loaded = await loadModeStores('');
    loaded.$railOpen.set('how');
    loaded.setMapMode('analyse');
    expect(loaded.$railOpen.get()).toBe('how');
    loaded.setMapMode('explore');
    loaded.$railOpen.set('settings');
    loaded.setMapMode('analyse');
    expect(loaded.$railOpen.get()).toBe('settings');
  });

  it('offers only How and Where in Analyse, none on Spread, every group elsewhere', async () => {
    const loaded = await loadModeStores('?analyse=1');
    expect(loaded.$visibleFilterGroups.get().map((group) => group.id)).toEqual(['where', 'how']);
    loaded.$analyseView.set('spread');
    expect(loaded.$visibleFilterGroups.get()).toEqual([]);
    loaded.setMapMode('explore');
    expect(loaded.$visibleFilterGroups.get()).toEqual(loaded.FILTER_GROUPS);
  });

  it('offers every mode in the switches, in order', async () => {
    const { MAP_MODES } = await loadModeStores();
    const { MODE_OPTIONS } = await import('~/lib/map-modes');
    expect(MODE_OPTIONS.map((option) => option.value)).toEqual(MAP_MODES);
  });

  it('comes back to Analyse as it was left: its choices, kept filters, map view and panel', async () => {
    const loaded = await loadModeStores('?analyse=1&ak=9515886&av=spread&ay=2012&uncert=100&view=-1.50,52.50,4.0');
    loaded.$analysePanelOpen.set(false);
    loaded.setMapMode('explore');
    expect(loaded.$analyseTaxon.get()).toBeNull();
    loaded.$taxonKeys.set([212]);
    loaded.$maxUncertainty.set(1000);
    loaded.$mapView.set({ lng: 20, lat: 10, zoom: 3 });

    loaded.setMapMode('analyse');
    expect(loaded.$analyseTaxon.get()).toBe(9515886);
    expect(loaded.$analyseView.get()).toBe('spread');
    expect(loaded.$analyseYear.get()).toBe(2012);
    expect(loaded.$taxonKeys.get()).toEqual([]);
    expect(loaded.$maxUncertainty.get()).toBe(100);
    expect(loaded.$mapView.get()).toEqual({ lng: -1.5, lat: 52.5, zoom: 4 });
    expect(loaded.$analysePanelOpen.get()).toBe(false);
  });

  it('puts Explore’s filters back after a trip to Analyse', async () => {
    const loaded = await loadModeStores('?taxon=212&cs=1&uncert=100');
    loaded.setMapMode('analyse');
    loaded.$maxUncertainty.set(1000);
    loaded.setMapMode('explore');
    expect(loaded.$taxonKeys.get()).toEqual([212]);
    expect(loaded.$citizenScience.get()).toBe(true);
    expect(loaded.$maxUncertainty.get()).toBe(100);
  });

  it('keeps Analyse’s own filters, not Explore’s, when a cell opens in Explore', async () => {
    const loaded = await loadModeStores('?uncert=100');
    loaded.setMapMode('analyse');
    loaded.$analyseTaxon.set(9515886);
    loaded.$maxUncertainty.set(1000);
    const { exploreAnalyseCell } = await import('~/stores/analyse-explore');
    const ring: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ];
    exploreAnalyseCell({ ring, wkt: 'POLYGON((0 0,1 0,1 1,0 0))', level: 5, tileTotal: 1 }, [0.5, 0.5, 3]);
    expect(loaded.$maxUncertainty.get()).toBe(1000);
  });

  it('drops Analyse from a link that also asks for Near me', async () => {
    const loaded = await loadModeStores('?near=1&analyse=1&ak=9515886');
    loaded.settleModeLink();
    expect(loaded.$analyseTaxon.get()).toBeNull();
    expect(location.search).not.toContain('analyse');
    expect(location.search).not.toContain('ak=');
  });

  it('clears filters Analyse lacks from an Analyse link, leaving its own', async () => {
    const loaded = await loadModeStores('?analyse=1&ak=9515886&cs=1&uncert=100');
    loaded.settleModeLink();
    expect(loaded.$citizenScience.get()).toBe(false);
    expect(loaded.$maxUncertainty.get()).toBe(100);
    const { $analyseFilter } = await import('~/stores/map-filter');
    expect($analyseFilter.get()).not.toHaveProperty('datasets');
    expect(location.search).not.toContain('cs=');
  });

  it('drops a cell panel with no cell, and a record that is not a key, from the link', async () => {
    const loaded = await loadModeStores('?panel=hex&record=-5');
    loaded.settleModeLink();
    expect(location.search).toBe('');
  });

  it('rewrites a backwards year range in the link', async () => {
    const loaded = await loadModeStores('?analyse=1&ak=9515886&ayr=2020-2010');
    loaded.settleModeLink();
    expect(location.search).toContain('ayr=2010-2020');
  });

  it('starts Analyse afresh when it has not been left this visit', async () => {
    const loaded = await loadModeStores('');
    loaded.setMapMode('analyse');
    expect(loaded.$analyseTaxon.get()).toBeNull();
    expect(loaded.$analysePanelOpen.get()).toBe(true);
  });

  it('does nothing when asked for the mode it is already in', async () => {
    const loaded = await loadModeStores('?near=1&at=51.5,-0.1');
    loaded.setMapMode('near');
    expect(loaded.$nearAt.get()).toEqual({ lat: 51.5, lng: -0.1 });
  });

  it('reads Explore’s Citizen science filter from a link, as the platforms’ datasets', async () => {
    const loaded = await loadModeStores('?cs=1');
    const { CITIZEN_SCIENCE_KEYS } = await import('~/lib/analyse/citizen-science');
    expect(loaded.$occurrenceFilter.get()).toEqual({ datasets: CITIZEN_SCIENCE_KEYS });
  });

  it('opens a pinned Analyse cell in Explore with its species and month, from every source', async () => {
    const loaded = await loadModeStores('?cs=1');
    loaded.setMapMode('analyse');
    loaded.$analyseTaxon.set(9515886);
    loaded.$analyseMonth.set(5);
    const { exploreAnalyseCell } = await import('~/stores/analyse-explore');
    const ring: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ];
    const geometry = { ring, wkt: 'POLYGON((0 0,1 0,1 1,0 0))', level: 5, tileTotal: 12 };
    exploreAnalyseCell(geometry, [0.5, 0.5, 3]);
    expect(loaded.$mode.get()).toBe('explore');
    expect(loaded.$taxonKeys.get()).toEqual([9515886]);
    expect(loaded.$months.get()).toEqual([5]);
    expect(loaded.$citizenScience.get()).toBe(false);
    expect(loaded.$panel.get()).toBe('hex');
  });

  it('offers no filters on Analyse’s Richness tab', async () => {
    const loaded = await loadModeStores('?analyse=1&atab=richness');
    expect(loaded.$visibleFilterGroups.get()).toEqual([]);
  });

  it('a link to one Analyse tab drops the other’s choices', async () => {
    const loaded = await loadModeStores('?analyse=1&atab=richness&ak=5&rg=Aves.class.Animalia');
    loaded.settleModeLink();
    expect(loaded.$analyseTaxon.get()).toBeNull();
    const { $richnessGroup } = await import('~/stores/richness');
    expect($richnessGroup.get()).toBe('Aves.class.Animalia');
  });
});
