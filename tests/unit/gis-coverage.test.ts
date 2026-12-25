/** How well recorded a selection is: the maps' ratings, the land, the gaps, the table's rows and the file of figures. */
import { deflateSync } from 'node:zlib';
import type { MapItem } from '~/lib/areas/model';
import { averageStep, countSteps, findGaps, wellRecordedShare } from '~/lib/gis/coverage';
import type { GroupRatings } from '~/lib/gis/ratings';
import type { Coverage } from '~/lib/gis/loadCoverage';
import { hexRows, sortHexRows, type HexSort } from '~/lib/gis/table';
import { hexAt, hexesAround, tileOf, tileSize, type GridHex } from '~/lib/richness/hexGrid';
import type { RecordingStep } from '~/lib/richness/steps';
import { GROUPS, INDEX, packFile, type PackedHex } from './helpers/group-maps';
import { json } from './helpers/network';

const mocks = vi.hoisted(() => ({ saveFile: vi.fn() }));
vi.mock('~/lib/util/saveFile', () => ({ saveFile: mocks.saveFile }));

const MIDDLE = hexAt([-0.5, 53.2], 5)!;
/** A hexagon and the six around it. */
const HEXES = [MIDDLE, ...hexesAround(MIDDLE)];

/** Ratings by a hexagon's position in HEXES. */
const ratingsOf =
  (...steps: [step: RecordingStep, records: number][]): GroupRatings =>
  (hex) => {
    const [step, records] = steps[HEXES.findIndex(({ place }) => place === hex.place)]!;
    return { step, records };
  };
const RATINGS = ratingsOf([4, 900], [3, 400], [2, 90], [1, 30], [1, 20], [0, 2], [2, 80]);

describe('adding up steps', () => {
  it('counts hexagons best first, with too few records only when there are some', () => {
    const counts = countSteps(HEXES, RATINGS);
    expect(counts.map(({ step, count }) => [step, count])).toEqual([
      [4, 1],
      [3, 1],
      [2, 2],
      [1, 2],
      [0, 1],
    ]);
    expect(wellRecordedShare(counts)).toBeCloseTo(2 / 7);
    expect(averageStep(counts)).toBeCloseTo(13 / 7);
    expect(countSteps([], RATINGS).map(({ step, share }) => [step, share])).toEqual([
      [4, 0],
      [3, 0],
      [2, 0],
      [1, 0],
    ]);
  });

  it('finds the land recorded least well, fewest records first', () => {
    const landOf = (hex: GridHex) => (hex.place === HEXES[5]!.place ? 0 : 100);
    const gaps = findGaps(HEXES, RATINGS, landOf, 3);
    expect(gaps).toEqual([
      { hex: HEXES[4], step: 1 },
      { hex: HEXES[3], step: 1 },
      { hex: HEXES[6], step: 2 },
    ]);
  });
});

describe('the table', () => {
  const coverage: Coverage = {
    hexes: HEXES,
    landOf: (hex) => HEXES.findIndex(({ place }) => place === hex.place) * 10,
    groups: [
      { reference: 'Aves.class.Animalia', title: 'Birds', ratings: RATINGS },
      { reference: null, title: 'All life', ratings: (hex) => ({ step: 4, records: RATINGS(hex).records * 2 }) },
    ],
  };
  const orderBy = (sort: HexSort) =>
    sortHexRows(
      hexRows(coverage, 1),
      sort,
      ([lng, lat]) => `Place ${Math.round(lng * 10)} ${Math.round(lat * 10)}`,
    ).map((row) => HEXES.indexOf(row.hex));

  it('gives each hexagon its steps, all life’s records and its land', () => {
    expect(hexRows(coverage, 1)[1]).toEqual({ hex: HEXES[1], steps: [3], records: 800, land: 10 });
    const birdsAlone = { ...coverage, groups: coverage.groups.slice(0, 1) };
    expect(hexRows(birdsAlone, 2)[1]).toMatchObject({ steps: [3], records: 400 });
  });

  it('orders by any column, unrated ones last either way', () => {
    expect(orderBy({ column: 0, isDescending: false })).toEqual([4, 3, 6, 2, 1, 0, 5]);
    expect(orderBy({ column: 0, isDescending: true })).toEqual([0, 1, 6, 2, 4, 3, 5]);
    expect(orderBy({ column: 'records', isDescending: false })).toEqual([5, 4, 3, 6, 2, 1, 0]);
    expect(orderBy({ column: 'land', isDescending: true })[0]).toBe(6);
    const byPlace = orderBy({ column: 'place', isDescending: false });
    expect(orderBy({ column: 'place', isDescending: true })[0]).toBe(byPlace.at(-1));
  });
});

describe('loading', () => {
  const TILE = tileOf(MIDDLE);
  const within = (hex: GridHex) => hex.place % tileSize(hex.level);
  const packed = (hex: GridHex, found: number): PackedHex => ({
    place: within(hex),
    richness: 100,
    found,
    records: 60,
    coverage: 181,
    firmness: 3,
  });
  const inTile = HEXES.filter((hex) => tileOf(hex) === TILE).sort((left, right) => left.place - right.place);
  const [first, second, third] = inTile as [GridHex, GridHex, GridHex];
  const index = { ...INDEX, files: { ...INDEX.files, 5: { [TILE]: [0, 5] } } };
  const LAND = new Uint8Array(Math.max(...HEXES.map(({ place }) => place)) + 1);
  LAND[second.place] = 100;

  /** Serves the maps, the land and GBIF, but for what `isBroken` picks out. */
  function serve(isBroken: (path: string) => boolean = () => false) {
    const files: Record<string, unknown> = {
      '/richness/index.json': index,
      '/richness/v1/groups.json': GROUPS,
      [`/richness/v1/5/${TILE}-main.bin`]: packFile({
        0: [packed(first, 95), packed(second, 30)],
        3: [packed(first, 95)],
      }),
      [`/richness/v1/5/${TILE}-1.bin`]: packFile({ 5: [packed(second, 95)] }),
      '/src/data/gis/land-5.bin': deflateSync(LAND),
      '/src/data/gis/land-6.bin': deflateSync(new Uint8Array(1)),
      '/graphql': {
        data: {
          occurrenceSearch: { documents: { total: 500 }, facet: { speciesKey: [] }, cardinality: { speciesKey: 40 } },
        },
      },
    };
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const path = new URL(String(input), 'http://site.test').pathname;
      asked.push(path);
      const body = isBroken(path) ? undefined : files[path];
      if (body instanceof Buffer) return new Response(Uint8Array.from(body));
      return body ? json(body) : json({}, 404);
    });
    return asked;
  }

  async function load() {
    vi.resetModules();
    return { ...(await import('~/lib/gis/loadCoverage')), ...(await import('~/lib/gis/export')) };
  }

  beforeEach(() => mocks.saveFile.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it('rates each group, whichever kind of file it is in, asking for each file once', async () => {
    const asked = serve();
    const { loadCoverage, mainGroups, groupTitle } = await load();
    const groups = [null, 'Aves.class.Animalia', 'Paridae.family.Aves'];
    const request = { level: 5, hexes: [first, second], isSkippingSea: false, groups } as const;
    const coverage = await loadCoverage(request);
    await loadCoverage(request);
    const steps = coverage.groups.map(({ ratings }) => [first, second].map((hex) => ratings(hex).step));
    expect(steps).toEqual([
      [4, 1],
      [4, 0],
      [0, 4],
    ]);
    expect(coverage.groups[0]!.ratings(first).records).toBe(101);
    expect([first, second].map(coverage.landOf)).toEqual([0, 100]);
    expect(coverage.landOf({ level: 5, place: 9_999_999 })).toBe(0);
    expect(asked.filter((path) => path.endsWith('-main.bin'))).toHaveLength(1);
    expect(asked.filter((path) => path.includes('land-5'))).toHaveLength(1);
    expect(await mainGroups()).toEqual([null, 'Aves.class.Animalia']);
    expect(await groupTitle(null)).toBe('All life');
  });

  it('has nothing recorded where the maps have no file', async () => {
    serve();
    const { loadCoverage } = await load();
    const elsewhere = hexAt([100, -40], 5)!;
    const { groups } = await loadCoverage({ level: 5, hexes: [elsewhere], isSkippingSea: false, groups: [null] });
    expect(groups[0]!.ratings(elsewhere)).toEqual({ step: 0, records: 0 });
    expect(groups[0]!.ratings(first)).toEqual({ step: 0, records: 0 });
  });

  it('leaves out open sea with nothing recorded', async () => {
    serve();
    const { loadCoverage } = await load();
    const { hexes } = await loadCoverage({
      level: 5,
      hexes: [first, second, third],
      isSkippingSea: true,
      groups: [null],
    });
    expect(hexes).toEqual([first, second]);
  });

  it('tries again after a file fails', async () => {
    serve((path) => path.endsWith('.bin'));
    const { loadCoverage } = await load();
    const request = { level: 5, hexes: [first], isSkippingSea: false, groups: [null] } as const;
    await expect(loadCoverage(request)).rejects.toThrow(/answered 404/);
    serve((path) => path.endsWith('-main.bin'));
    await expect(loadCoverage(request)).rejects.toThrow(/answered 404/);
    serve();
    expect((await loadCoverage(request)).groups[0]!.ratings(first).step).toBe(4);
  });

  describe('the file of figures', () => {
    const area: MapItem = { name: 'Fen', shape: { kind: 'circle', centre: [-0.5, 53.2], radiusKm: 1 } };
    const savedRows = () => (mocks.saveFile.mock.lastCall![1] as string).split('\r\n');

    it('has a row for each area', async () => {
      serve();
      const { saveFigures } = await load();
      const items = [{ ...area, shape: { ...area.shape, centre: [-0.5, 53.2], radiusKm: 1 } }] as MapItem[];
      await saveFigures({ items, group: null, view: null });
      const [header, ...rows] = savedRows();
      expect(header).toMatch(/^Name,Size km2,Records,Species,Records per km2,Group rated,Hexagons,Hexagons: well/);
      expect(rows).toEqual([expect.stringMatching(/^Fen,3\.\d+,500,40,[\d.]+,All life,1,0,0,0,0,1$/)]);
    });

    it('has one for the view when nothing is drawn, or none without a view', async () => {
      serve();
      const { saveFigures } = await load();
      const counted = { level: 5, hexes: [first, second, third], isAround: false } as const;
      const view = { filter: {}, counted: { ...counted, hexes: [...counted.hexes] } };
      await saveFigures({ items: [], group: null, view });
      expect(savedRows()[1]).toMatch(/^Everything in view,[\d.]+,500,40,[\d.]+,All life,2,1,0,0,1,0$/);
      await saveFigures({ items: [], group: null, view: { filter: null, counted: null } });
      expect(savedRows()).toHaveLength(1);
      await saveFigures({ items: [], group: null, view: { filter: {}, counted: null } });
      await saveFigures({ items: [], group: null, view: null });
      expect(savedRows()).toHaveLength(1);
    });
  });
});

describe('ratings’ cache', () => {
  it('drops its oldest files once it holds many', async () => {
    vi.resetModules();
    const { loadRatings } = await import('~/lib/gis/ratings');
    const tiles = Array.from({ length: 401 }, (_unused, tile) => tile);
    const index = { ...INDEX, files: { ...INDEX.files, 6: Object.fromEntries(tiles.map((tile) => [tile, [0]])) } };
    const fetched = vi.fn(async (_path: string) => new Response(Uint8Array.from(packFile({ 0: [] }))));
    vi.stubGlobal('fetch', fetched);
    const hexes = tiles.map((tile): GridHex => ({ level: 6, place: tile * tileSize(6) }));
    await loadRatings(index, 0, hexes);
    await loadRatings(index, 0, hexes.slice(0, 1));
    expect(fetched).toHaveBeenCalledTimes(402);
    vi.unstubAllGlobals();
  });
});
