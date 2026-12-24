/** GBIF's GraphQL API: predicates from REST filters, named facets, records and common names per taxon. */
import { isGraphql, stubNetwork } from './helpers/network';

async function gbif() {
  vi.resetModules();
  return import('~/lib/gbif');
}

/** A request's GraphQL query text and variables. */
function sent(url: URL) {
  return {
    query: url.searchParams.get('query') ?? '',
    variables: JSON.parse(url.searchParams.get('variables') ?? '{}') as Record<string, unknown>,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('toPredicate', () => {
  it('keeps ranges as REST strings, lists as `in`, and leaves out unset values', async () => {
    const { toPredicate } = await gbif();
    expect(toPredicate({ year: '1990,2000', month: [5, 6], hasCoordinate: true, country: undefined })).toEqual({
      type: 'and',
      predicates: [
        { type: 'equals', key: 'year', value: '1990,2000' },
        { type: 'in', key: 'month', values: ['5', '6'] },
        { type: 'equals', key: 'hasCoordinate', value: 'true' },
      ],
    });
  });

  it('ORs several polygons, as REST does repeated geometry', async () => {
    const { toPredicate } = await gbif();
    expect(toPredicate({ geometry: 'POLYGON((a))' }).predicates).toEqual([
      { type: 'within', geometry: 'POLYGON((a))' },
    ]);
    expect(toPredicate({ geometry: ['POLYGON((a))', 'POLYGON((b))'] }).predicates).toEqual([
      {
        type: 'or',
        predicates: [
          { type: 'within', geometry: 'POLYGON((a))' },
          { type: 'within', geometry: 'POLYGON((b))' },
        ],
      },
    ]);
  });
});

describe('facetsBySearches', () => {
  it('counts under each filter in one request, and reads no values as none', async () => {
    const calls = stubNetwork(() => ({
      data: {
        search_0: { facet: { speciesKey: [{ key: '1', count: 4 }] } },
        search_1: { facet: { countryCode: null } },
      },
    }));
    const { facetsBySearches } = await gbif();
    const counts = await facetsBySearches([
      { filter: { taxonKey: 5 }, field: 'speciesKey', size: 20_000 },
      { filter: { taxonKey: 6 }, field: 'country', size: 1 },
    ]);
    expect(counts).toEqual([[{ name: '1', count: 4 }], []]);
    expect(calls).toHaveLength(1);
    const { query, variables } = sent(calls[0]!);
    expect(query).toContain('search_0: occurrenceSearch(predicate: $predicate_0) { facet { speciesKey(size: 20000)');
    expect(query).toContain('search_1: occurrenceSearch(predicate: $predicate_1) { facet { countryCode(size: 1)');
    expect(Object.keys(variables)).toEqual(['predicate_0', 'predicate_1']);
  });
});

describe('countryYearCounts', () => {
  it("asks once for every country's records by year, nested in the country facet", async () => {
    const calls = stubNetwork(() => ({
      data: {
        occurrenceSearch: {
          facet: {
            countryCode: [
              { key: 'GB', count: 4, occurrences: { facet: { year: [{ key: 2004, count: 3 }] } } },
              { key: 'FR', count: 1, occurrences: { facet: { year: null } } },
            ],
          },
        },
      },
    }));
    const { countryYearCounts } = await gbif();
    const counts = await countryYearCounts({ taxonKey: 5, year: [1500, 2010] });
    expect(counts.get('GB')).toEqual({ count: 4, years: new Map([[2004, 3]]) });
    expect(counts.get('FR')).toEqual({ count: 1, years: new Map() });
    expect(calls).toHaveLength(1);
    const { query, variables } = sent(calls[0]!);
    expect(query).toContain('countryCode(size: 300) { key count occurrences { facet { year(size: 600)');
    expect(JSON.stringify(variables)).toContain('1500,2010');
  });

  it('reads no countries as none', async () => {
    stubNetwork(() => ({ data: { occurrenceSearch: { facet: { countryCode: null } } } }));
    const { countryYearCounts } = await gbif();
    expect((await countryYearCounts({ taxonKey: 5 })).size).toBe(0);
  });
});

describe('namedOccurrenceFacets', () => {
  it('names taxa and datasets, under REST field names and string keys', async () => {
    const calls = stubNetwork(() => ({
      data: {
        occurrenceSearch: {
          documents: { total: 9 },
          facet: {
            speciesKey: [{ key: '5', count: 3, taxon: { scientificName: 'Turdus merula' } }],
            month: [{ key: 4, count: 2 }],
            countryCode: [{ key: 'GB', count: 1 }],
            datasetKey: [{ key: 'd1', count: 1, dataset: { title: 'Garden birds' } }],
          },
        },
      },
    }));
    const api = await gbif();
    const result = await api.namedOccurrenceFacets(
      { taxonKey: 212 },
      ['speciesKey', 'month', 'country', 'datasetKey'],
      {
        limits: { speciesKey: 50 },
      },
    );
    expect(result).toEqual({
      count: 9,
      facets: {
        speciesKey: [{ name: '5', count: 3, label: 'Turdus merula' }],
        month: [{ name: '4', count: 2 }],
        country: [{ name: 'GB', count: 1 }],
        datasetKey: [{ name: 'd1', count: 1, label: 'Garden birds' }],
      },
    });
    const { query, variables } = sent(calls[0]!);
    expect(calls[0]!.origin).toBe('https://graphql.gbif.org');
    expect(query).toContain('speciesKey(size: 50) { key count taxon { scientificName } }');
    expect(query).toContain('countryCode(size: 200) { key count }');
    expect(query).toContain('datasetKey(size: 200) { key count dataset { title } }');
    expect(variables).toEqual({
      predicate: {
        type: 'and',
        predicates: [
          { type: 'equals', key: 'taxonKey', value: '212' },
          { type: 'equals', key: 'occurrenceStatus', value: 'PRESENT' },
        ],
      },
    });
  });

  it('retries an answer of only errors and does not keep it', async () => {
    vi.useFakeTimers();
    let isBroken = true;
    const calls = stubNetwork(() =>
      isBroken
        ? { data: null, errors: [{ message: 'upstream' }] }
        : { data: { occurrenceSearch: { documents: { total: 1 }, facet: {} } } },
    );
    const api = await gbif();
    const failing = api.namedOccurrenceFacets({}, ['month']).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await failing).toBeInstanceOf(api.GbifUnavailableError);
    isBroken = false;
    await expect(api.namedOccurrenceFacets({}, ['month'])).resolves.toEqual({ count: 1, facets: { month: [] } });
    expect(calls.filter(isGraphql)).toHaveLength(5);
    vi.useRealTimers();
  });

  it('retries an answer whose search came back null beside an error', async () => {
    vi.useFakeTimers();
    let isBroken = true;
    const calls = stubNetwork(() => ({
      data: { occurrenceSearch: isBroken ? null : { documents: { total: 1 }, facet: {} } },
      ...(isBroken && { errors: [{ message: '400: Bad Request' }] }),
    }));
    const api = await gbif();
    const failing = api.namedOccurrenceFacets({}, ['month']).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await failing).toBeInstanceOf(api.GbifUnavailableError);
    isBroken = false;
    await expect(api.namedOccurrenceFacets({}, ['month'])).resolves.toEqual({ count: 1, facets: { month: [] } });
    expect(calls.filter(isGraphql)).toHaveLength(5);
    vi.useRealTimers();
  });
});

describe('firstRecordsByTaxon', () => {
  it('buckets records by taxon in one request, with each species key and name', async () => {
    const calls = stubNetwork(() => ({
      data: {
        occurrenceSearch: {
          facet: {
            speciesKey: [
              {
                key: '7',
                taxon: { scientificName: 'Erithacus rubecula' },
                occurrences: { documents: { results: [{ key: 70, taxonID: '13094', publisher: null }] } },
              },
            ],
          },
        },
      },
    }));
    const api = await gbif();
    const records = await api.firstRecordsByTaxon(
      [7, 8],
      'SPECIES',
      { datasetKey: 'inat', license: ['CC0_1_0'] },
      {
        perTaxon: 2,
      },
    );
    expect([...records]).toEqual([
      [7, { name: 'Erithacus rubecula', records: [{ key: 70, taxonID: '13094', speciesKey: 7 }] }],
    ]);
    const { query, variables } = sent(calls[0]!);
    expect(query).toContain('speciesKey(size: 2) { key taxon { scientificName } occurrences { documents(size: 2)');
    expect(variables).toEqual({
      predicate: {
        type: 'and',
        predicates: [
          { type: 'in', key: 'taxonKey', values: ['7', '8'] },
          { type: 'equals', key: 'datasetKey', value: 'inat' },
          { type: 'equals', key: 'occurrenceStatus', value: 'PRESENT' },
          { type: 'in', key: 'license', values: ['CC0_1_0'] },
        ],
      },
    });
  });

  it('asks several filters in one request, each with its own predicate', async () => {
    const bucket = (count: number) => ({
      key: '7',
      count,
      taxon: { scientificName: 'Erithacus rubecula' },
      occurrences: { documents: { results: [{ key: 1, taxonID: '13094' }] } },
    });
    const calls = stubNetwork(() => ({
      data: {
        search_0: { facet: { speciesKey: [bucket(3)] } },
        search_1: { facet: { speciesKey: [bucket(50)] } },
      },
    }));
    const api = await gbif();
    const [photos, everything] = await api.firstRecordsBySearches(
      [7],
      'SPECIES',
      [
        { filter: { datasetKey: 'inat' }, perTaxon: 1 },
        { filter: {}, perTaxon: 0 },
      ],
      {},
    );
    expect(calls.filter(isGraphql)).toHaveLength(1);
    expect(photos!.get(7)?.name).toBe('Erithacus rubecula');
    expect(everything!.get(7)?.count).toBe(50);
    const { query, variables } = sent(calls[0]!);
    expect(query).toContain('search_0: occurrenceSearch(predicate: $predicate_0)');
    expect(query).toContain('documents(size: 0)');
    expect(Object.keys(variables)).toEqual(['predicate_0', 'predicate_1']);
    await expect(api.firstRecordsBySearches([1], 'SUBSPECIES', [], {})).rejects.toThrow(/SUBSPECIES/);
  });

  it('finds no records when GBIF answers without the rank’s facet', async () => {
    stubNetwork(() => ({ data: { occurrenceSearch: { facet: {} } } }));
    const api = await gbif();
    expect((await api.firstRecordsByTaxon([7], 'SPECIES', {}, { perTaxon: 1 })).size).toBe(0);
  });

  it('finds no records for a search GBIF left out of its answer', async () => {
    stubNetwork(() => ({ data: { search_1: { facet: {} } } }));
    const api = await gbif();
    const searches = [
      { filter: {}, perTaxon: 1 },
      { filter: {}, perTaxon: 1 },
    ];
    const results = await api.firstRecordsBySearches([7], 'SPECIES', searches, {});
    expect(results.map((result) => result.size)).toEqual([0, 0]);
  });

  it('batches the main ranks only', async () => {
    const api = await gbif();
    expect([api.canBatchRank('GENUS'), api.canBatchRank('SUBSPECIES')]).toEqual([true, false]);
    await expect(api.firstRecordsByTaxon([1], 'SUBSPECIES', {}, { perTaxon: 1 })).rejects.toThrow(/SUBSPECIES/);
  });
});

describe('searchOccurrencesByDate', () => {
  it('sorts by date and reads taxa and lists back as REST records', async () => {
    const calls = stubNetwork(() => ({
      data: {
        occurrenceSearch: {
          documents: {
            total: 41,
            results: [
              {
                key: 70,
                publisher: null,
                datasetName: ['Garden birds'],
                recordedBy: ['Ann', 'Bob'],
                classification: {
                  usage: { key: '7', name: 'Erithacus rubecula (Linnaeus, 1758)', rank: 'SPECIES' },
                  acceptedUsage: { key: '7', name: 'Erithacus rubecula (Linnaeus, 1758)' },
                  classification: [
                    { key: '212', name: 'Aves', rank: 'CLASS' },
                    { key: '7', name: 'Erithacus rubecula', rank: 'SPECIES' },
                  ],
                },
              },
              { key: 71, classification: null },
            ],
          },
        },
      },
    }));
    const api = await gbif();
    const page = await api.searchOccurrencesByDate({ taxonKey: 212 }, { order: 'DESC', limit: 20, offset: 40 });
    expect(page).toEqual({
      count: 41,
      results: [
        {
          key: 70,
          datasetName: 'Garden birds',
          recordedBy: 'Ann | Bob',
          classKey: 212,
          class: 'Aves',
          speciesKey: 7,
          species: 'Erithacus rubecula',
          taxonKey: 7,
          scientificName: 'Erithacus rubecula (Linnaeus, 1758)',
          taxonRank: 'SPECIES',
          acceptedTaxonKey: 7,
          acceptedScientificName: 'Erithacus rubecula (Linnaeus, 1758)',
        },
        { key: 71 },
      ],
    });
    expect(sent(calls[0]!).query).toContain('documents(size: 20, from: 40, sortBy: eventDate, sortOrder: DESC)');
  });

  it('stops paging where GBIF does, without asking', async () => {
    const calls = stubNetwork(() => undefined);
    const api = await gbif();
    const page = { order: 'ASC', limit: 20, offset: api.MAX_DATED_RECORDS } as const;
    expect(await api.searchOccurrencesByDate({}, page)).toEqual({ count: 0, results: [] });
    expect(calls).toHaveLength(0);
  });
});

describe('vernacularNamesByTaxon', () => {
  it('looks up every taxon in one request, leaving out those GBIF does not know', async () => {
    const robin = { vernacularName: 'Robin', language: 'eng' };
    const calls = stubNetwork(() => ({ data: { k7: { vernacularNames: [robin] }, k8: null, k9: {} } }));
    const api = await gbif();
    expect([...(await api.vernacularNamesByTaxon([7, 8, 9]))]).toEqual([
      [7, [robin]],
      [9, []],
    ]);
    expect(calls).toHaveLength(1);
    expect(sent(calls[0]!).query).toContain('k8: taxonInfo(key: "8") { vernacularNames { vernacularName language } }');
  });

  it('sends nothing for no taxa', async () => {
    const calls = stubNetwork(() => undefined);
    const api = await gbif();
    expect((await api.vernacularNamesByTaxon([])).size).toBe(0);
    expect(calls).toHaveLength(0);
  });
});
