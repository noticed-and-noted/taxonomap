// @vitest-environment jsdom
/** A species' own address: the map with its About open, for as long as it is. */
import { addressFor, addressParams, isMapPath, MAP_HEADING, MAP_HEADING_ID, MAP_TITLE } from '~/lib/map-page';
import { openAddress } from './helpers/stores';

const BLACKBIRD = 2490719;
const BLACKBIRD_ADDRESS = `/species/${BLACKBIRD}/turdus-merula/`;
const ROBIN = 2492462;

/** The stores as a page at `address` opens with them. */
async function openAt(address: string) {
  await openAddress(address);
  document.title = 'Common Blackbird (Turdus merula) · Taxonomap';
  document.body.innerHTML = `<h1 id="${MAP_HEADING_ID}">Common Blackbird</h1>`;
  return { ...(await import('~/stores/explorer')), ...(await import('~/stores/url-sync')) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
const address = () => location.pathname + location.search;

describe('map addresses', () => {
  it('are the map’s own and each species’, not other pages’', () => {
    expect(['/', BLACKBIRD_ADDRESS, '/species/1/a'].map(isMapPath)).toEqual([true, true, true]);
    expect(['/tree', '/species/1', '/species/view/1', '/species/1/a/b'].map(isMapPath)).toEqual(Array(4).fill(false));
  });

  it('read and write the same state, whichever way it is addressed', () => {
    const params = addressParams(new URL(`https://app.test${BLACKBIRD_ADDRESS}?about=range`));
    expect(params.toString()).toBe(`about=range&panel=about&taxon=${BLACKBIRD}`);
    expect(addressFor(BLACKBIRD_ADDRESS, params)).toEqual({ pathname: BLACKBIRD_ADDRESS, search: 'about=range' });
    expect(addressFor('/', params)).toEqual({ pathname: '/', search: params.toString() });
  });
});

describe('a species address', () => {
  it('opens About on its species, and says the link named it', async () => {
    const map = await openAt(BLACKBIRD_ADDRESS);
    expect(map.$panel.get()).toBe('about');
    expect(map.$taxonKeys.get()).toEqual([BLACKBIRD]);
    expect(map.linkParams().get('taxon')).toBe(String(BLACKBIRD));
  });

  it('stays while About does, and gives way to the map’s once it shows anything else', async () => {
    const map = await openAt(BLACKBIRD_ADDRESS);
    map.settleLink(() => {});
    expect(address()).toBe(BLACKBIRD_ADDRESS);

    const steps = history.length;
    map.$taxonKeys.set([ROBIN]);
    await settle();
    expect(address()).toBe(`/?panel=about&taxon=${ROBIN}`);
    expect(history.length).toBe(steps + 1);
    expect(document.title).toBe(MAP_TITLE);
    expect(document.querySelector('h1')!.textContent).toBe(MAP_HEADING);
  });

  it('is left on a page with no map heading to rename', async () => {
    const map = await openAt(BLACKBIRD_ADDRESS);
    document.body.innerHTML = '';
    map.$panel.set('none');
    await settle();
    expect(address()).toBe(`/?taxon=${BLACKBIRD}`);
  });

  it('is not overridden by the About the map was last left on', async () => {
    const map = await openAt(`/?panel=about&taxon=${ROBIN}&about=range`);
    map.$panel.set('results');
    const navigation = Object.assign(new Event('astro:before-preparation'), {
      to: new URL(BLACKBIRD_ADDRESS, location.href),
      navigationType: 'push',
    });
    document.dispatchEvent(navigation);
    expect(addressParams(navigation.to).get('taxon')).toBe(String(BLACKBIRD));
    expect(addressParams(navigation.to).get('panel')).toBe('about');
    expect(navigation.to.searchParams.has('taxon')).toBe(false);
  });
});
