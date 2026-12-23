/** Asking GBIF about a richness hexagon: the taxa a group stands for, and the hexagon's outline and neighbours. */
import { FILED_ELSEWHERE, taxonKeysOf } from '~/lib/richness/groupTaxa';
import { hexAreaAt } from '~/lib/richness/hexArea';
import { TAXON_GROUPS } from '~/stores/taxon';
import { GROUPS } from './helpers/group-maps';
import { stubNetwork } from './helpers/network';

const { signal } = new AbortController();
afterEach(() => vi.unstubAllGlobals());

describe('taxonKeysOf', () => {
  const withGroup = (name: string) => ({ ...GROUPS, names: GROUPS.names.with(3, name) });

  it('needs no filter for all life', async () => {
    const calls = stubNetwork(() => []);
    expect(await taxonKeysOf(GROUPS, 0, signal)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('finds a group by its whole name, in its kingdom, at its rank if it can', async () => {
    stubNetwork(() => [
      { key: 1, canonicalName: 'Parus', rank: 'GENUS', kingdom: 'Plantae' },
      { key: 2, canonicalName: 'Parus major', rank: 'SPECIES', kingdom: 'Animalia' },
      { key: 3, canonicalName: 'Parus', rank: 'FAMILY', kingdom: 'Animalia' },
      { key: 4, canonicalName: 'Parus', rank: 'GENUS', kingdom: 'Animalia' },
    ]);
    expect(await taxonKeysOf(GROUPS, 6, signal)).toEqual([4]);
  });

  it('takes another rank, and says when there is no such taxon', async () => {
    stubNetwork((url) =>
      url.searchParams.get('q') === 'Strigiformes'
        ? [{ key: 5, canonicalName: 'Strigiformes', rank: 'CLASS', kingdom: 'Animalia' }]
        : [],
    );
    expect(await taxonKeysOf(GROUPS, 4, signal)).toEqual([5]);
    expect(await taxonKeysOf(GROUPS, 5, signal)).toBeNull();
  });

  it('matches nothing to a group outside any kingdom', async () => {
    stubNetwork(() => [{ key: 6, canonicalName: 'Animalia', rank: 'KINGDOM', kingdom: 'Animalia' }]);
    expect(await taxonKeysOf({ ...GROUPS, rankOf: GROUPS.rankOf.with(1, 2) }, 1, signal)).toBeNull();
  });

  it('files reptiles and bony fishes as the What filter does', async () => {
    const keysOf = (label: string) => TAXON_GROUPS.find((group) => group.label === label)!.taxa.map(({ key }) => key);
    expect(await taxonKeysOf(withGroup('Reptilia'), 3, signal)).toEqual(keysOf('Reptiles'));
    expect(FILED_ELSEWHERE['Teleostei']).toEqual(keysOf('Fish'));
  });
});

/** The corners of a WKT polygon. */
const cornersOf = (wkt: string) => [...wkt.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, lng, lat]) => [+lng!, +lat!]);

describe('hexAreaAt', () => {
  it('outlines a hexagon and the six around it, each sharing an edge with it', () => {
    const { hexagon, around } = hexAreaAt([-1.5, 52.5], 4);
    const corners = new Set(cornersOf(hexagon[0]!).map(String));
    expect(corners.size).toBe(6);
    expect(around).toHaveLength(6);
    for (const neighbour of around) {
      const shared = new Set(cornersOf(neighbour).map(String)).intersection(corners);
      expect(shared.size).toBe(2);
    }
  });

  it('cuts one across the date line in two', () => {
    expect(hexAreaAt([180, 10], 3).hexagon).toEqual([expect.stringMatching(/^MULTIPOLYGON/)]);
  });

  it.each([90, -90])('covers the pole at %i° in two halves, as GBIF refuses it whole', (pole) => {
    const { hexagon, around } = hexAreaAt([20, pole], 2);
    const [west, east] = hexagon.map(cornersOf);
    expect(hexagon).toHaveLength(2);
    expect(west).toEqual(
      expect.arrayContaining([
        [-180, pole],
        [0, pole],
      ]),
    );
    expect(east).toEqual(
      expect.arrayContaining([
        [0, pole],
        [180, pole],
      ]),
    );
    expect(west!.every(([lng]) => lng! <= 0) && east!.every(([lng]) => lng! >= 0)).toBe(true);
    expect([...west!, ...east!].every(([, lat]) => Math.abs(lat!) > 80)).toBe(true);
    // Picked from beside it, the pole's hexagon is a neighbour with the same outline.
    const beside = hexAreaAt([20, pole - Math.sign(pole) * 3], 2);
    expect([...beside.hexagon, ...beside.around]).toEqual(expect.arrayContaining(hexagon));
    expect(around.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps every neighbour of a pole’s hexagon narrow enough for GBIF', () => {
    for (const neighbour of hexAreaAt([20, 90], 2).around) {
      const parts = neighbour.split(')),((').map((part) => cornersOf(part).map(([lng]) => lng!));
      expect(parts.every((lngs) => Math.max(...lngs) - Math.min(...lngs) < 180)).toBe(true);
    }
  });
});
