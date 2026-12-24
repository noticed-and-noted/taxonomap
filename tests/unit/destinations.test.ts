// @vitest-environment jsdom
/** Where the header search can go: finding a mode or page by typing, and switching the map to it. */
import { destinationsMatching } from '~/lib/destinations';
import { openAddress } from './helpers/stores';

const matchIds = (text: string) => destinationsMatching(text).map((destination) => destination.id);

describe('destinationsMatching', () => {
  it('finds a mode or page by its name, a word of it, or a related word', () => {
    expect(matchIds('Near me')).toEqual(['near']);
    expect(matchIds('life')).toEqual(['tree']);
    expect(matchIds(' migration ')).toEqual(['series']);
    expect(matchIds('analyse')).toEqual(['richness', 'series']);
  });

  it('matches only from a word’s start, and only once enough is typed', () => {
    expect(matchIds('ichness')).toEqual([]);
    expect(matchIds('tr')).toEqual([]);
    expect(matchIds('tre')).toEqual(['tree']);
    expect(matchIds('tree frog')).toEqual([]);
  });
});

describe('the map’s destination', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  async function loadStores(search: string) {
    await openAddress(`/${search}`);
    return { ...(await import('~/stores/destination')), ...(await import('~/stores/mode')) };
  }

  it('is the mode, or Analyse’s open tab', async () => {
    expect((await loadStores('')).$mapDestination.get()).toBe('explore');
    expect((await loadStores('?near=1')).$mapDestination.get()).toBe('near');
    expect((await loadStores('?areas=1')).$mapDestination.get()).toBe('areas');
    expect((await loadStores('?analyse=1')).$mapDestination.get()).toBe('series');
    expect((await loadStores('?analyse=1&atab=richness')).$mapDestination.get()).toBe('richness');
  });

  it('opens each mode and tab, from any other', async () => {
    const { $mapDestination, showMapDestination } = await loadStores('');
    for (const destination of ['richness', 'near', 'series', 'areas', 'richness', 'explore'] as const) {
      showMapDestination(destination);
      expect($mapDestination.get()).toBe(destination);
    }
  });

  it('opens a tab of Analyse in one history step', async () => {
    const { showMapDestination } = await loadStores('');
    const steps = history.length;
    showMapDestination('richness');
    await Promise.resolve();
    expect(location.search).toBe('?analyse=1&atab=richness');
    expect(history.length).toBe(steps + 1);
  });
});
