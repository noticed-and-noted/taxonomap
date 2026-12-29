// @vitest-environment jsdom
/** Dots as a mode: its link, the filters it sets aside, its title screen, its search rows and the way into Explore. */
import { openAddress } from './helpers/stores';

async function loadDots(search = '') {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/explorer')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/filters')),
    ...(await import('~/stores/map-messages')),
    ...(await import('~/stores/dots-intro')),
    ...(await import('~/stores/dot-explore')),
    ...(await import('~/components/organisms/site/omniboxOptions')),
  };
}

const BIRDS = 212;

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('Dots mode', () => {
  it('opens from its link and closes the picked cell', async () => {
    expect((await loadDots('?dots=1')).$mode.get()).toBe('dots');
    const loaded = await loadDots('?hex=1.5,2.25,7&panel=hex');
    loaded.setMapMode('dots');
    expect(loaded.$selectedHex.get()).toBeNull();
    expect(loaded.$panel.get()).toBe('none');
  });

  it('puts back the filters it set aside', async () => {
    const loaded = await loadDots('?taxon=5231190');
    loaded.setMapMode('dots');
    expect(loaded.$taxonKeys.get()).toEqual([]);
    loaded.setMapMode('explore');
    expect(loaded.$taxonKeys.get()).toEqual([5231190]);
  });

  it('opens Explore on the picked dot with its group', async () => {
    const loaded = await loadDots(`?dots=1&taxon=${BIRDS}`);
    loaded.$selectedHex.set([-1.5, 52.5, 6]);
    const geometry = { polygon: 'POLYGON((0 0,1 0,1 1,0 0))' } as unknown as NonNullable<
      ReturnType<typeof loaded.$hexGeometry.get>
    >;
    loaded.$hexGeometry.set(geometry);
    loaded.exploreDot();
    expect(loaded.$mode.get()).toBe('explore');
    expect(loaded.$taxonKeys.get()).toEqual([BIRDS]);
    expect(loaded.$selectedHex.get()).toEqual([-1.5, 52.5, 9]);
    expect(loaded.$hexGeometry.get()).toEqual(geometry);
    expect(loaded.$panel.get()).toBe('hex');
  });
});

describe('the title screen', () => {
  it('shows once, and never over the other modes', async () => {
    expect((await loadDots('')).$dotsIntroOpen.get()).toBe(false);
    const loaded = await loadDots('?dots=1');
    expect(loaded.$dotsIntroOpen.get()).toBe(true);
    loaded.finishDotsIntro();
    expect(loaded.$dotsIntroOpen.get()).toBe(false);
    expect((await loadDots('?dots=1')).$dotsIntroOpen.get()).toBe(false);
  });

  it('stays out of the way of a link to a place', async () => {
    expect((await loadDots('?dots=1&view=-1.50,52.50,5.0')).$dotsIntroOpen.get()).toBe(false);
  });
});

describe('search in Dots', () => {
  it('lists groups, then places, then species', async () => {
    const { dotOptions } = await loadDots('?dots=1');
    const places = Array.from({ length: 6 }, (_unused, index) => ({ name: `Birdtown ${index}`, lng: 0, lat: 0 }));
    const hits = [{ key: BIRDS }] as unknown as Parameters<typeof dotOptions>[2];
    const kinds = dotOptions('Bi', places, hits).map(({ kind }) => kind);
    expect(kinds).toEqual(['group', 'place', 'place', 'place', 'place', 'taxon']);
    expect(dotOptions(' ', [], [])).toEqual([]);
  });
});
