/** The header search's recent picks, kept in localStorage. */
import type { NameHit } from '~/lib/gbif';
import {
  $recentSearches,
  loadRecentSearches,
  MAX_RECENT_SEARCHES,
  rememberPlace,
  rememberTaxon,
} from '~/stores/recent-searches';
import { memoryStorage } from './helpers/storage';

const STORAGE_KEY = 'recent-searches';
const KENYA = { name: 'Kenya', detail: 'Country', lng: 37.9, lat: 0.02 };

const taxonHit = (key: number, extra: Partial<NameHit> = {}): NameHit => ({
  key,
  scientificName: `Species ${key}`,
  rank: 'SPECIES',
  source: 'index',
  ...extra,
});

const store = (value: unknown) => localStorage.setItem(STORAGE_KEY, JSON.stringify(value));

describe('recent searches', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    store([]);
    loadRecentSearches();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the newest first, each once, up to the limit', () => {
    rememberPlace(KENYA);
    for (const key of [1, 2, 1]) rememberTaxon(taxonHit(key));
    const kept = () =>
      $recentSearches.get().map((search) => (search.kind === 'taxon' ? search.taxon.key : search.place.name));
    expect(kept()).toEqual([1, 2, 'Kenya']);
    rememberTaxon(taxonHit(3));
    expect(kept()).toEqual([3, 1, 2]);
    expect(kept()).toHaveLength(MAX_RECENT_SEARCHES);
  });

  it('keeps only what names a taxon, and no common name that is still being looked up', () => {
    rememberTaxon(taxonHit(1, { commonName: 'Robin', count: 9 }));
    rememberTaxon(taxonHit(2, { commonName: 'Provisional', isNamePending: true }));
    expect($recentSearches.get()).toEqual([
      { kind: 'taxon', taxon: { key: 2, scientificName: 'Species 2', rank: 'SPECIES' } },
      { kind: 'taxon', taxon: { key: 1, scientificName: 'Species 1', rank: 'SPECIES', commonName: 'Robin' } },
    ]);
  });

  it('reads back what an earlier visit left, dropping entries it can’t use', () => {
    const robin = { kind: 'taxon', taxon: { key: 1, scientificName: 'Erithacus rubecula', rank: 'SPECIES' } };
    const boxed = { kind: 'place', place: { ...KENYA, bbox: [33.9, -4.7, 41.9, 5] } };
    store([
      null,
      { kind: 'page' },
      { kind: 'taxon' },
      { kind: 'taxon', taxon: { key: 1, scientificName: 'No such rank', rank: 'BLOB' } },
      { kind: 'taxon', taxon: { key: 1, scientificName: 'Odd name', commonName: 5, rank: 'SPECIES' } },
      { kind: 'place' },
      { kind: 'place', place: { ...KENYA, lat: null } },
      { kind: 'place', place: { ...KENYA, bbox: [1, 2] } },
      robin,
      boxed,
    ]);
    loadRecentSearches();
    expect($recentSearches.get()).toEqual([robin, boxed]);
  });

  it('ignores a stored value that isn’t a list, or can’t be read', () => {
    rememberPlace(KENYA);
    store({ kind: 'place' });
    loadRecentSearches();
    localStorage.setItem(STORAGE_KEY, '{');
    loadRecentSearches();
    expect($recentSearches.get()).toEqual([{ kind: 'place', place: KENYA }]);
  });

  it('starts empty with nothing stored', () => {
    localStorage.removeItem(STORAGE_KEY);
    loadRecentSearches();
    expect($recentSearches.get()).toEqual([]);
  });

  it('keeps this page’s picks when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    rememberPlace(KENYA);
    expect($recentSearches.get()).toEqual([{ kind: 'place', place: KENYA }]);
  });
});
