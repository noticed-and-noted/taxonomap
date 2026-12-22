/** The What filter's taxa: names for display, and adding, replacing and removing taxa. */
import type { NameRow } from '~/lib/data/types';
import type { NameHit } from '~/lib/gbif';
import { json, snapshots, stubNetwork } from './helpers/network';

const NAMES: NameRow[] = [[797, 'O', 'Lepidoptera', 'Butterflies and moths', 10]];

async function load() {
  vi.resetModules();
  const explorer = await import('~/stores/explorer');
  const taxon = await import('~/stores/taxon');
  return { ...explorer, ...taxon };
}

/** Makes the loaded GBIF client retry at once; its real back-off is tested in http.test.ts. */
async function skipRetryWaits() {
  const { configureHttp } = await import('~/lib/gbif/http');
  configureHttp({ sleep: () => Promise.resolve() });
}

const robin = { key: 2492462, scientificName: 'Erithacus rubecula', rank: 'SPECIES' as const };

afterEach(() => vi.unstubAllGlobals());

describe('lookupTaxon', () => {
  it('uses the name index, then GBIF, then gives up', async () => {
    stubNetwork((url) => {
      if (url.pathname === '/v1/species/358')
        return { key: 358, scientificName: 'Reptilia', rank: 'CLASS', vernacularName: 'Reptile class' };
      // Named by englishName(), like everywhere else, not by GBIF's own vernacularName.
      if (url.pathname === '/v1/species/358/vernacularNames') {
        return {
          results: [
            { vernacularName: 'Reptiles', language: 'eng' },
            { vernacularName: 'Reptiles', language: 'eng' },
            { vernacularName: 'Reptiles', language: 'fra' },
          ],
        };
      }
      return snapshots({ names: NAMES })(url);
    });
    const { lookupTaxon } = await load();
    await expect(lookupTaxon(797)).resolves.toEqual({
      key: 797,
      scientificName: 'Lepidoptera',
      rank: 'ORDER',
      commonName: 'Butterflies and moths',
    });
    await expect(lookupTaxon(358)).resolves.toEqual({
      key: 358,
      scientificName: 'Reptilia',
      rank: 'CLASS',
      commonName: 'Reptiles',
    });
    await expect(lookupTaxon(1)).resolves.toBeNull();
  });

  it('names a taxon as iNaturalist does, without asking GBIF for its names', async () => {
    const calls = stubNetwork((url) => {
      if (url.pathname === '/v1/species/358') return { key: 358, scientificName: 'Reptilia', rank: 'CLASS' };
      if (url.pathname === '/v1/occurrence/search' && url.searchParams.get('datasetKey'))
        return { results: [{ key: 1, taxonID: '40151' }], count: 1, endOfRecords: true };
      if (url.host === 'api.inaturalist.org' && url.pathname === '/v2/taxa/40151')
        return { results: [{ id: 40151, name: 'Reptilia', rank_level: 50, preferred_common_name: 'Reptiles' }] };
      return snapshots({ names: NAMES })(url);
    });
    const { lookupTaxon } = await load();
    await expect(lookupTaxon(358)).resolves.toEqual({
      key: 358,
      scientificName: 'Reptilia',
      rank: 'CLASS',
      commonName: 'Reptiles',
    });
    expect(calls.some((url) => url.pathname.endsWith('/vernacularNames'))).toBe(false);
  });

  it('keeps a taxon whose common names fail to load', async () => {
    stubNetwork((url) => {
      if (url.pathname === '/v1/species/44') return { key: 44, scientificName: 'Chordata', rank: 'PHYLUM' };
      if (url.pathname === '/v1/species/44/vernacularNames') return json({ message: 'down' }, 500);
      return snapshots({ names: NAMES })(url);
    });
    const { lookupTaxon } = await load();
    await skipRetryWaits();
    await expect(lookupTaxon(44)).resolves.toEqual({ key: 44, scientificName: 'Chordata', rank: 'PHYLUM' });
  });

  it('keeps a one-tap group’s own name, so a reload names Fungi as the button did', async () => {
    const calls = stubNetwork(snapshots({ names: NAMES }));
    const { lookupTaxon } = await load();
    await expect(lookupTaxon(5)).resolves.toMatchObject({ scientificName: 'Fungi', commonName: 'Fungi' });
    expect(calls).toHaveLength(0);
  });
});

describe('lookupTaxon when iNaturalist fails', () => {
  afterEach(() => vi.doUnmock('~/lib/photos/taxon-photos'));

  it('falls back to GBIF’s names', async () => {
    vi.doMock('~/lib/photos/taxon-photos', async (original) => ({
      ...(await original<typeof import('~/lib/photos/taxon-photos')>()),
      inatNames: () => Promise.reject(new Error('down')),
    }));
    stubNetwork((url) => {
      if (url.pathname === '/v1/species/358') return { key: 358, scientificName: 'Reptilia', rank: 'CLASS' };
      if (url.pathname === '/v1/species/358/vernacularNames')
        return { results: [{ vernacularName: 'Reptiles', language: 'eng' }] };
      return snapshots({ names: NAMES })(url);
    });
    const { lookupTaxon } = await load();
    await expect(lookupTaxon(358)).resolves.toMatchObject({ commonName: 'Reptiles' });
  });
});

describe('taxonFromHit', () => {
  it('keeps the display fields of a search hit', async () => {
    const { taxonFromHit } = await load();
    const indexHit: NameHit = { ...robin, count: 5, source: 'index' };
    const liveHit: NameHit = { ...robin, commonName: 'Robin', source: 'suggest' };
    expect(taxonFromHit(indexHit)).toEqual(robin);
    expect(taxonFromHit(liveHit)).toEqual({ ...robin, commonName: 'Robin' });
  });
});

describe('taxon selection', () => {
  beforeEach(() => stubNetwork(snapshots({ names: NAMES })));

  it('adds taxa in key order, refusing duplicates and a full list', async () => {
    const store = await load();
    expect(store.addTaxon(robin)).toBe('added');
    expect(store.addTaxon({ key: 212, scientificName: 'Aves', rank: 'CLASS' })).toBe('added');
    expect(store.$taxonKeys.get()).toEqual([212, 2492462]);
    expect(store.addTaxon(robin)).toBe('already');
    store.$taxonKeys.set(Array.from({ length: store.MAX_TAXA }, (_unused, index) => index + 1));
    expect(store.addTaxon(robin)).toBe('full');
  });

  it('replaces the applied taxa with one', async () => {
    const store = await load();
    store.addTaxon(robin);
    store.replaceTaxa({ key: 212, scientificName: 'Aves', rank: 'CLASS' });
    expect(store.$taxonKeys.get()).toEqual([212]);
    store.replaceTaxa({ key: 797, scientificName: '', rank: 'ORDER', loading: true });
    expect(store.$taxonKeys.get()).toEqual([797]);
  });

  it('keeps the selected cell and its panel open when the taxa change', async () => {
    const store = await load();
    store.$selectedHex.set([1, 2]);
    store.$panel.set('hex');
    store.addTaxon(robin);
    expect(store.$selectedHex.get()).toEqual([1, 2]);
    expect(store.$panel.get()).toBe('hex');
    store.removeTaxon(robin.key);
    expect(store.$selectedHex.get()).toEqual([1, 2]);
    expect(store.$panel.get()).toBe('hex');
    expect(store.$taxonKeys.get()).toEqual([]);
  });

  it('publishes placeholders at once, then the names', async () => {
    const store = await load();
    const seen: string[][] = [];
    const off = store.$taxa.subscribe((list) => seen.push(list.map((taxon) => taxon.scientificName)));
    store.$taxonKeys.set([212]);
    expect(store.$taxa.get()[0]?.loading).toBe(true);
    await vi.waitFor(() => expect(store.$taxa.get()[0]?.scientificName).toBe('Aves'));
    expect(seen).toContainEqual(['Taxon 212']);
    expect(store.$taxa.get()[0]?.loading).toBeUndefined();
    off();
  });

  it('keeps placeholders for taxa it cannot name, and drops answers for a selection that moved on', async () => {
    stubNetwork(snapshots({}));
    const store = await load();
    const off = store.$taxa.listen(() => {});
    store.$taxonKeys.set([1]);
    store.$taxonKeys.set([2]);
    await vi.waitFor(() =>
      expect(store.$taxa.get()).toEqual([{ key: 2, scientificName: 'Taxon 2', rank: 'UNRANKED' }]),
    );
    // Known names need no lookup.
    store.primeTaxonInfo({ key: 3, scientificName: 'Known', rank: 'GENUS' });
    store.$taxonKeys.set([3]);
    expect(store.$taxa.get()[0]?.scientificName).toBe('Known');
    off();
  });

  it('looks a picked taxon up when its name was still loading, rather than keeping GBIF\u2019s', async () => {
    const { addTaxon, taxonFromHit } = await import('~/stores/taxon');
    const taxon = taxonFromHit({
      key: 77,
      scientificName: 'Coprinus comatus',
      rank: 'SPECIES',
      commonName: 'Lawyer\u2019s Wig',
      isNamePending: true,
    });
    expect(taxon.commonName).toBeUndefined();
    expect(taxon.loading).toBe(true);
    expect(addTaxon(taxon)).toBe('added');
  });

  it('shows a picked taxon by name straight away (no lookup)', async () => {
    const store = await load();
    const off = store.$taxa.listen(() => {});
    store.addTaxon(robin);
    expect(store.$taxa.get()[0]?.scientificName).toBe('Erithacus rubecula');
    off();
  });
});

describe('toggleTaxa', () => {
  it('adds a whole group, removes it again, and refuses past the limit', async () => {
    stubNetwork(snapshots({ names: NAMES }));
    const { $taxonKeys, MAX_TAXA, TAXON_GROUPS, toggleTaxa } = await load();
    const reptiles = TAXON_GROUPS.find((group) => group.label === 'Reptiles')!.taxa;
    $taxonKeys.set([212]);
    expect(toggleTaxa(reptiles)).toBe('added');
    expect($taxonKeys.get()).toEqual([212, 11418114, 11493978, 11592253]);
    expect(toggleTaxa(reptiles)).toBe('removed');
    expect($taxonKeys.get()).toEqual([212]);
    $taxonKeys.set(Array.from({ length: MAX_TAXA - 1 }, (_unused, index) => index + 1));
    expect(toggleTaxa(reptiles)).toBe('full');
    expect($taxonKeys.get()).toHaveLength(MAX_TAXA - 1);
  });
});
