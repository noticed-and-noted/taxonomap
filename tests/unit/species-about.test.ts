/** What About's tabs, figures and title bar take from a species' data. */
import { busiestMonth, filledTabs, lineageLinks, redListLabel, viewerLanguageFirst } from '~/lib/species/about';
import type { SpeciesData, TaxonRef } from '~/lib/species/data';
import { aboutPath } from '~/lib/species/links';

const EMPTY: SpeciesData = {
  key: 1,
  slug: 'a-b',
  scientificName: 'A b',
  canonicalName: 'A b',
  rank: 'SPECIES',
  classification: [],
  vernacular: [],
  synonyms: [],
  count: 0,
  years: [],
  months: [],
  countries: [],
  datasets: [],
  siblings: [],
  generated: '2026-01-01T00:00:00Z',
};

describe('filledTabs', () => {
  it('leaves out tabs with nothing in them', () => {
    expect(filledTabs(EMPTY, false)).toEqual(['overview']);
    const introduced = { ...EMPTY, synonyms: ['C d'], distribution: { introduced: ['GB'], invasive: [] } };
    expect(filledTabs(introduced, false)).toEqual(['overview', 'range', 'names']);
  });

  it('shows all six, in order, for a well-recorded species', () => {
    const full: SpeciesData = {
      ...EMPTY,
      count: 5,
      countries: [['GB', 5]],
      vernacular: [{ code: 'eng', language: 'English', names: ['Bee'] }],
      siblings: [{ key: 2, scientificName: 'A c', count: 1 }],
    };
    expect(filledTabs(full, true)).toEqual(['overview', 'range', 'stats', 'names', 'relatives', 'sounds']);
  });
});

it('finds the busiest month, if any record has one', () => {
  expect(busiestMonth([1, 9, 3])).toEqual({ month: 1, count: 9 });
  expect(busiestMonth([0, 0])).toBeNull();
  expect(busiestMonth([])).toBeNull();
});

it('puts the viewer’s language first and keeps the rest in order', () => {
  const groups = [
    { code: 'eng', language: 'English', names: ['Robin'] },
    { code: 'deu', language: 'German', names: ['Rotkehlchen'] },
    { code: 'fra', language: 'French', names: ['Rouge-gorge'] },
  ];
  const languages = (locale: string) => viewerLanguageFirst(groups, locale).map((group) => group.language);
  expect(languages('fr-CA')).toEqual(['French', 'English', 'German']);
  expect(languages('ja')).toEqual(['English', 'German', 'French']);
});

it('links a lineage’s chosen ranks into the tree', () => {
  const lineage: TaxonRef[] = [
    { key: 212, name: 'Aves', rank: 'CLASS' },
    { key: 729, name: 'Passeriformes', rank: 'ORDER' },
  ];
  expect(lineageLinks(lineage, ['CLASS', 'FAMILY'])).toEqual([{ label: 'Aves', href: '/tree/?focus=212' }]);
});

it('labels a Red List category, linking it where IUCN’s ID is known', () => {
  expect(redListLabel(undefined)).toBeNull();
  expect(redListLabel({ code: 'VU', iucnTaxonId: '22710' })).toMatchObject({
    label: 'Vulnerable',
    href: 'https://www.iucnredlist.org/species/22710',
  });
  expect(redListLabel({ code: 'XX' })).toMatchObject({ label: 'XX', href: undefined });
});

it('links to About on the map', () => {
  expect(aboutPath(212)).toBe('/?panel=about&taxon=212');
});
