/**
 * Live contract tests: one request per endpoint we depend on, asserting the
 * response fields the app reads. Run with `pnpm test:contract`.
 * Not part of default CI (network-dependent); a scheduled job runs them weekly.
 */
import { loadAreaSpecies } from '~/lib/areas/data';
import {
  BACKBONE_DATASET_KEY,
  circleToWkt,
  configureHttp,
  facetsBySearches,
  findImages,
  getOccurrence,
  getOrganization,
  getParents,
  getSpecies,
  getSynonyms,
  getVernacularNames,
  listByRank,
  occurrenceFacets,
  occurrenceTileTemplate,
  searchVernacular,
  speciesYearCounts,
  suggestSpecies,
  thumbnailUrl,
} from '~/lib/gbif';
import { userAgent } from '~/lib/gbif/node-transport';
import { loadNewSpecies, loadTotals, loadYearComparison } from '~/lib/gis/figures';
import { decodeHexes, HEX_PER_TILE, mergeHexes, type Hex } from '~/lib/map/occGrid';
import { geometryOf } from '~/lib/map/style';

const ROBIN = 2492462; // Erithacus rubecula
const SPARROW = 5231190; // Passer domesticus
const AVES = 212;

beforeAll(() => {
  configureHttp({
    transport: (url, requestInit) => fetch(url, { ...requestInit, headers: { 'User-Agent': userAgent() } }),
    maxRetries: 2,
  });
});

const tile = (template: string) => template.replace('{z}', '0').replace('{x}', '0').replace('{y}', '0');

const thumb = (url: string) => fetch(url).then((response) => [response.status, response.headers.get('content-type')]);

describe('maps', () => {
  it('density PNG tile', async () => {
    const response = await fetch(tile(occurrenceTileTemplate({ taxonKey: AVES, year: [2000, 2010] })));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('density MVT tile', async () => {
    const response = await fetch(tile(occurrenceTileTemplate({ taxonKey: AVES }, {}, 'mvt')));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('protobuf');
  });

  it('adhoc tile is used for the photo filter', async () => {
    const url = tile(occurrenceTileTemplate({ taxonKey: AVES, hasImage: true }));
    expect(url).toContain('/adhoc/');
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
  });

  it('GIS mode: totals, each year’s figures and each year’s species over a drawn outline', async () => {
    const geometry = 'POLYGON((-3.6 50.6,-3.3 50.6,-3.3 50.8,-3.6 50.8,-3.6 50.6))';
    const [totals, species, comparison, fresh] = await Promise.all([
      loadTotals({ geometry }),
      loadAreaSpecies({ geometry }),
      loadYearComparison({ geometry }, 2020),
      loadNewSpecies({ geometry }, 2020),
    ]);
    expect(totals.records).toBeGreaterThan(0);
    // GBIF's distinct count is an estimate, near the number listed.
    expect(totals.species / species.counts.length).toBeGreaterThan(0.9);
    expect(totals.species / species.counts.length).toBeLessThan(1.1);
    expect(comparison.records.value).toBe(totals.years.get(2020));
    expect(comparison.months.reduce((sum, month) => sum + month.value, 0)).toBeGreaterThan(0);
    expect(comparison.species.value).toBeLessThanOrEqual(totals.species);
    expect(fresh.usual).toBeGreaterThan(0);
  });

  describe('hex counts agree with an occurrence search over the same cell', () => {
    // England at z7: dense, and tile 63/41 shares edges with the other two.
    const ZOOM = 7;
    const TILES = [
      { x: 63, y: 41 },
      { x: 64, y: 41 },
      { x: 63, y: 42 },
    ];
    const mvt = (zoom: number, tileX: number, tileY: number, style: Parameters<typeof occurrenceTileTemplate>[1]) =>
      fetch(
        occurrenceTileTemplate({}, style, 'mvt')
          .replace('{z}', String(zoom))
          .replace('{x}', String(tileX))
          .replace('{y}', String(tileY)),
      ).then((response) => response.arrayBuffer());
    const sumTotals = async (data: ArrayBuffer) => {
      const [{ VectorTile }, { PbfReader }] = await Promise.all([import('@mapbox/vector-tile'), import('pbf')]);
      let sum = 0;
      for (const layer of Object.values(new VectorTile(new PbfReader(data)).layers))
        for (let index = 0; index < layer.length; index++) sum += Number(layer.feature(index).properties['total']);
      return sum;
    };

    it('GBIF hex bins count each record twice (hexRecords halves them)', async () => {
      const hexUrl = tile(occurrenceTileTemplate({}, { hexPerTile: HEX_PER_TILE }, 'mvt'));
      const pointUrl = hexUrl.replace(/&?bin=hex&hexPerTile=\d+/, '');
      expect(pointUrl).not.toBe(hexUrl);
      const [hex, points] = await Promise.all(
        [hexUrl, pointUrl].map((url) =>
          fetch(url)
            .then((response) => response.arrayBuffer())
            .then(sumTotals),
        ),
      );
      expect(hex).toBe(2 * points!);
    });

    it('merged cells, edge cells included, match the search', async () => {
      const decoded = await Promise.all(
        TILES.map(async (hexTile) =>
          decodeHexes(await mvt(ZOOM, hexTile.x, hexTile.y, { hexPerTile: HEX_PER_TILE }), hexTile, ZOOM),
        ),
      );
      const homeIds = new Set(decoded[0]!.filter((hex) => hex.properties.home).map((hex) => hex.properties.id));
      const cells = [...mergeHexes(decoded).values()];
      // The busiest cells of the middle tile that also come in a neighbour's padding, and the busiest inside it.
      const shared = cells.filter((cell) =>
        decoded.slice(1).some((otherTile) => otherTile.some((hex) => hex.properties.id === cell.properties.id)),
      );
      const byTotal = (left: Hex, right: Hex) => right.properties.total - left.properties.total;
      const picks = [
        ...shared.sort(byTotal).slice(0, 4),
        ...cells
          .filter((cell) => homeIds.has(cell.properties.id))
          .sort(byTotal)
          .slice(0, 2),
      ];
      const errors = await Promise.all(
        picks.map(async (pick) => {
          const geometry = geometryOf(pick)!;
          const result = await occurrenceFacets({ geometry: geometry.wkt }, [], {});
          return Math.abs(pick.properties.total / result.count - 1);
        }),
      );
      // GBIF snaps records to tile pixels, so a cell can be a few percent off; padded copies were off several-fold.
      errors.sort((left, right) => left - right);
      expect(errors[Math.floor(errors.length / 2)]).toBeLessThan(0.02);
      expect(Math.max(...errors)).toBeLessThan(0.25);
    });
  });
});

describe('species', () => {
  it('suggest (scientific names)', async () => {
    const result = await suggestSpecies('Erithacus rub');
    expect(result[0]).toMatchObject({ key: expect.any(Number), rank: expect.any(String) });
    expect(result.some((species) => species.key === ROBIN)).toBe(true);
    expect(result[0]?.canonicalName ?? result[0]?.scientificName).toEqual(expect.any(String));
  });

  it('vernacular search returns vernacularNames[]', async () => {
    const result = await searchVernacular('house sparrow');
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]?.vernacularNames?.[0]).toMatchObject({ vernacularName: expect.any(String) });
  });

  it('listByRank bulk names', async () => {
    const result = await listByRank('PHYLUM', 0, 20);
    expect(result.results[0]).toMatchObject({
      key: expect.any(Number),
      rank: 'PHYLUM',
      scientificName: expect.any(String),
    });
    expect(result.results.every((taxon) => taxon.datasetKey === BACKBONE_DATASET_KEY)).toBe(true);
  });

  it('detail', async () => {
    const usage = await getSpecies(SPARROW);
    expect(usage).toMatchObject({ key: SPARROW, rank: 'SPECIES', canonicalName: 'Passer domesticus', classKey: AVES });
    expect(typeof usage.numDescendants).toBe('number');
  });

  it('vernacularNames', async () => {
    const result = await getVernacularNames(SPARROW);
    expect(result.results[0]).toMatchObject({ vernacularName: expect.any(String), language: expect.any(String) });
  });

  it('synonyms', async () => {
    const result = await getSynonyms(SPARROW, 5);
    expect(Array.isArray(result.results)).toBe(true);
    expect(result.results[0]).toMatchObject({ key: expect.any(Number), scientificName: expect.any(String) });
  });

  it('parents', async () => {
    const result = await getParents(SPARROW);
    expect(result.map((parent) => parent.rank)).toEqual(expect.arrayContaining(['KINGDOM', 'CLASS', 'GENUS']));
  });
});

describe('occurrences', () => {
  it('facets with limit=0', async () => {
    const result = await occurrenceFacets({ taxonKey: ROBIN }, ['year', 'month', 'country', 'datasetKey'], {
      facetLimit: 5,
    });
    expect(result.count).toBeGreaterThan(1_000_000);
    for (const field of ['year', 'month', 'country', 'datasetKey']) {
      expect(result.facets[field]?.[0]).toMatchObject({ name: expect.any(String), count: expect.any(Number) });
    }
  });

  it('species in an area (WKT polygon + speciesKey facet)', async () => {
    const result = await occurrenceFacets({ geometry: circleToWkt(51.507, -0.128, 2) }, ['speciesKey'], {
      facetLimit: 10,
    });
    expect(result.facets['speciesKey']?.length).toBeGreaterThan(0);
  });

  it('every species of an area at once, past REST’s 1,000 a page, for several searches', async () => {
    const geometry = circleToWkt(51.507, -0.128, 10);
    const species = { filter: { geometry }, field: 'speciesKey', size: 200_000 } as const;
    const [all, threatened, countries] = await facetsBySearches([
      species,
      { ...species, filter: { geometry, iucn: ['VU'] } },
      { ...species, field: 'country', size: 1 },
    ]);
    expect(all!.length).toBeGreaterThan(1000);
    expect(threatened!.length).toBeGreaterThan(0);
    expect(threatened!.length).toBeLessThan(all!.length);
    expect(countries![0]?.name).toBe('GB');
  });

  it('several species’ records by year', async () => {
    const counts = await speciesYearCounts([ROBIN, SPARROW], { geometry: circleToWkt(51.507, -0.128, 10) });
    expect(counts.get(ROBIN)?.years.get(2020)).toBeGreaterThan(0);
    expect(counts.get(SPARROW)?.years.size).toBeGreaterThan(1);
  });

  it('images with media[] and licences', async () => {
    const result = await findImages({ taxonKey: ROBIN }, { limit: 10 });
    expect(result.count).toBeGreaterThan(0);
    expect(result.images.length).toBeGreaterThan(0);
    expect(result.images[0]).toMatchObject({ url: expect.stringMatching(/^https?:/), licence: expect.any(String) });
    // GBIF image cache thumbnail (occurrence key + md5 of identifier).
    expect(await thumb(thumbnailUrl(result.images[0]!, '200x'))).toEqual([200, 'image/jpeg']);
  });

  it('single record and its publisher', async () => {
    const { images } = await findImages({ taxonKey: ROBIN }, { limit: 1 });
    const record = await getOccurrence(images[0]!.occurrenceKey);
    expect(record).toMatchObject({ key: images[0]!.occurrenceKey, datasetKey: expect.any(String) });
    const organization = await getOrganization(record.publishingOrgKey as string);
    expect(organization).toMatchObject({ key: record.publishingOrgKey, title: expect.any(String) });
  });
});
