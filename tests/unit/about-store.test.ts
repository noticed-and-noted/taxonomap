// @vitest-environment jsdom
/** About on the map: what opens and closes it, and where Back goes. */
import { memoryStorage } from './helpers/storage';
import { openAddress } from './helpers/stores';

/** Where the records are is asked for once per flight. */
const recordsView = vi.fn();
vi.mock('~/lib/map/taxonView', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/map/taxonView')>()),
  recordsView: (...args: unknown[]) => recordsView(...args),
}));

const ROBIN = 2492462;
const BLACKBIRD = 2490719;

async function stores(search = '') {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/explorer')),
    ...(await import('~/stores/filters')),
    ...(await import('~/stores/near')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/fit-search')),
    ...(await import('~/stores/url-sync')),
    ...(await import('~/stores/about')),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  recordsView.mockReset().mockResolvedValue(null);
});
afterEach(() => vi.unstubAllGlobals());

describe('opening About', () => {
  it('filters the map to the taxon and flies there, in one history step', async () => {
    const about = await stores('?hex=1.5,2.25,7&panel=hex');
    const steps = history.length;
    about.openAbout(ROBIN);
    await settle();

    expect(about.$openAboutKey.get()).toBe(ROBIN);
    expect(about.$selectedHex.get()).toBeNull();
    expect(recordsView).toHaveBeenCalledOnce();
    expect(history.length).toBe(steps + 1);
    expect(location.search).toBe(`?panel=about&taxon=${ROBIN}`);
  });

  it('does nothing when it is already open on that taxon', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.openAbout(ROBIN);
    expect(recordsView).not.toHaveBeenCalled();
  });

  it('keeps the map still when the fit setting is off', async () => {
    const about = await stores();
    about.$fitOnSearch.set(false);
    about.openAbout(ROBIN);
    expect(recordsView).not.toHaveBeenCalled();
  });

  it('starts another taxon on its first tab', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}&about=names`);
    expect(about.$aboutTab.get()).toBe('names');
    about.openAbout(BLACKBIRD);
    expect(about.$aboutTab.get()).toBe('overview');
  });
});

describe('closing About', () => {
  it('goes back to the panel, cell and filters it was opened from', async () => {
    const about = await stores('?hex=1.5,2.25,7&panel=hex&photo=1&taxon=212');
    about.openAbout(ROBIN);
    about.$hasPhoto.set(false);
    about.closeAbout();
    await settle();

    expect(about.$panel.get()).toBe('hex');
    expect(about.$selectedHex.get()).toEqual([1.5, 2.25, 7]);
    expect(about.$taxonKeys.get()).toEqual([212]);
    expect(about.$hasPhoto.get()).toBe(true);
    // The restored filter's own taxon was never About's.
    expect(about.$isAboutBehind.get()).toBe(false);
    expect(new URLSearchParams(location.search).get('panel')).toBe('hex');
  });

  it('goes back to Near me with its area', async () => {
    const about = await stores('?near=1&at=51.500,-0.100');
    about.openAbout(ROBIN);
    expect(about.$mode.get()).toBe('explore');
    about.closeAbout();
    expect(about.$mode.get()).toBe('near');
    expect(about.$nearAt.get()).toEqual({ lat: 51.5, lng: -0.1 });
  });

  it('steps back through relatives one at a time', async () => {
    const about = await stores('?panel=results');
    about.openAbout(ROBIN);
    about.openAbout(BLACKBIRD);
    about.closeAbout();
    expect(about.$openAboutKey.get()).toBe(ROBIN);
    about.closeAbout();
    expect(about.$panel.get()).toBe('results');
    expect(about.$taxonKeys.get()).toEqual([]);
  });

  it('goes to all records when a link opened it', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.closeAbout();
    expect(about.$panel.get()).toBe('results');
    expect(about.$taxonKeys.get()).toEqual([]);
    about.closeAbout();
    expect(about.$panel.get()).toBe('results');
  });

  it('closes to all records when its filter is cleared, tab and all', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}&about=range`);
    about.clearFilters();
    expect(about.$panel.get()).toBe('results');
    expect(about.$aboutTab.get()).toBe('overview');
  });
});

describe('About behind the results, or tucked aside', () => {
  it('is forgotten when the filter is cleared from its records', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.$panel.set('results');
    about.clearFilters();
    expect(about.$panel.get()).toBe('results');
    expect(about.$isAboutBehind.get()).toBe(false);
  });

  it('stays a step away from its records and cells', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.$panel.set('results');
    expect(about.$isAboutBehind.get()).toBe(true);
    about.$selectedHex.set([1, 2, 3]);
    about.$panel.set('hex');
    expect(about.$isAboutBehind.get()).toBe(true);
    about.returnToAbout();
    expect(about.$openAboutKey.get()).toBe(ROBIN);
    expect(about.$selectedHex.get()).toBeNull();
  });

  it('is remembered while tucked, until it is forgotten or another taxon is picked', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.$panel.set('none');
    expect(about.$tuckedAboutKey.get()).toBe(ROBIN);
    about.$taxonKeys.set([BLACKBIRD]);
    expect(about.$tuckedAboutKey.get()).toBeNull();
    about.$taxonKeys.set([ROBIN]);
    about.forgetAbout();
    expect(about.$tuckedAboutKey.get()).toBeNull();
  });

  it('follows the browser’s Back', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.syncFromUrl('?panel=results');
    expect(about.$panel.get()).toBe('results');
    expect(about.$openAboutKey.get()).toBeNull();
  });
});

describe('flyToAboutCountry', () => {
  it('flies to the taxon in a country, then to all of it, counting each', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}`);
    about.flyToAboutCountry('GB');
    about.flyToAboutCountry(null);
    expect(recordsView.mock.calls).toEqual([[{ taxonKey: ROBIN, country: 'GB' }], [{ taxonKey: ROBIN }]]);
    expect(about.$aboutFlights.get()).toBe(2);
  });

  it('does nothing with About closed', async () => {
    (await stores()).flyToAboutCountry('GB');
    expect(recordsView).not.toHaveBeenCalled();
  });
});

describe('settleAboutLink', () => {
  it('wins over a mode and cell left on, keeping the tab, with no history step', async () => {
    const about = await stores(`?panel=about&taxon=${ROBIN}&about=stats&near=1&hex=1,2,3`);
    const steps = history.length;
    about.settleAboutLink();
    expect(about.$mode.get()).toBe('explore');
    expect(about.$selectedHex.get()).toBeNull();
    expect(about.$openAboutKey.get()).toBe(ROBIN);
    expect(about.$aboutTab.get()).toBe('stats');
    expect(history.length).toBe(steps);
  });

  it('shows all records for a link with no taxon, and leaves other links alone', async () => {
    const about = await stores('?panel=about');
    about.settleAboutLink();
    expect(about.$panel.get()).toBe('results');
    about.settleAboutLink();
    expect(about.$panel.get()).toBe('results');
  });
});

describe('openAboutFromLink', () => {
  /** A click on the text inside a link. */
  async function clickOn(href: string, init: MouseEventInit = {}) {
    const about = await stores();
    document.body.innerHTML = `<a href="${href}"><span>About</span></a>`;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    document.addEventListener('click', about.openAboutFromLink, { capture: true, once: true });
    document.querySelector('span')!.dispatchEvent(click);
    return { about, click };
  }

  it('opens an About link in place', async () => {
    const { about, click } = await clickOn(`/?panel=about&taxon=${ROBIN}`);
    expect(click.defaultPrevented).toBe(true);
    expect(about.$openAboutKey.get()).toBe(ROBIN);
  });

  it('leaves other links, and clicks for a new tab, to the browser', async () => {
    document.addEventListener('click', (event) => event.stopPropagation(), { once: true });
    expect((await clickOn('#elsewhere')).click.defaultPrevented).toBe(false);
    const { about, click } = await clickOn(`/?panel=about&taxon=${ROBIN}`, { metaKey: true });
    expect(click.defaultPrevented).toBe(false);
    expect(about.$openAboutKey.get()).toBeNull();
  });
});
