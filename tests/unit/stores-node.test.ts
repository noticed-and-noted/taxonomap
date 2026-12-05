/** The URL-synced stores outside a browser (at build time): defaults, and no writes. */
import { DEFAULT_RAMP } from '~/lib/ramp';

it('start at their defaults and never touch the URL', async () => {
  const sync = await import('~/stores/url-sync');
  const taxon = sync.urlAtom(sync.codecs.int('taxon', 5));
  expect(taxon.get()).toBe(5);
  taxon.set(6);
  sync.syncFromUrl();
  expect(taxon.get()).toBe(5);
  expect(sync.hrefWith('/tree')).toBe('/tree');
});

it('keep the default ramp without a window or document', async () => {
  const { $ramp, setRamp } = await import('~/stores/ramp');
  expect($ramp.get()).toBe(DEFAULT_RAMP);
  vi.stubGlobal('localStorage', { setItem: vi.fn(), removeItem: vi.fn() });
  setRamp('plasma');
  expect($ramp.get()).toBe('plasma');
  vi.unstubAllGlobals();
});

it('give the tree page its URL state', async () => {
  const tree = await import('~/stores/tree');
  expect([tree.$treeFocus.get(), tree.$treeLayout.get(), tree.$treeMetric.get()]).toEqual([null, 'auto', 'records']);
});

it('start onboarding unseen and empty at build time', async () => {
  const onboarding = await import('~/stores/onboarding');
  expect([onboarding.$tourSeen.get(), onboarding.$checklistHidden.get(), onboarding.$checklistDone.get()]).toEqual([
    false,
    false,
    [],
  ]);
});

it('start reading, map-fit and update state at their defaults at build time', async () => {
  const [{ $reading, DEFAULT_READING }, { $fitOnSearch }, { $applyUpdate }] = await Promise.all([
    import('~/stores/reading'),
    import('~/stores/fit-search'),
    import('~/stores/app-update'),
  ]);
  expect([$reading.get(), $fitOnSearch.get(), $applyUpdate.get()]).toEqual([DEFAULT_READING, true, null]);
});

it('start the share card landscape at build time', async () => {
  const { $shareShape } = await import('~/stores/share');
  expect($shareShape.get()).toBe('landscape');
});

it('start the share hint hidden at build time', async () => {
  const { $shareHint } = await import('~/stores/share-hint');
  expect($shareHint.get()).toBeNull();
});
