// @vitest-environment jsdom
/** GIS mode's hexagons on the page's map, with a stand-in for the map, the layers and the workers. */
import type { Map as MlMap } from 'maplibre-gl';
import { stepColour } from '~/components/atoms/stepColour';
import type { MapLayer } from '~/lib/gis/layers';
import type { GisLayersOptions } from '~/lib/map/gisStack';
import { showNames, townsOn } from '~/lib/map/towns';
import type { GroupListener } from '~/lib/richness/groupClient';
import type { GroupHexes, GroupView } from '~/lib/richness/groupHexes';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { hexAt, type GridHex } from '~/lib/richness/hexGrid';
import { GROUPS, INDEX } from './helpers/group-maps';

/** One of the workers, as its layer sees it. */
interface FakeClient {
  ask: ReturnType<typeof vi.fn<(view: GroupView) => boolean>>;
  stop: ReturnType<typeof vi.fn>;
  listener: GroupListener;
}

const mocks = vi.hoisted(() => ({
  loadCatalogue: vi.fn(),
  loadCoast: vi.fn(),
  clients: [] as unknown[],
  setLook: vi.fn(),
  setValues: vi.fn(),
  setOutlines: vi.fn(),
}));
vi.mock('~/lib/gis/coast', () => ({ loadCoast: mocks.loadCoast }));
vi.mock('~/lib/richness/catalogue', async (original) => ({
  ...(await original<typeof import('~/lib/richness/catalogue')>()),
  loadCatalogue: mocks.loadCatalogue,
}));
vi.mock('~/lib/richness/groupClient', () => ({
  openGroups: (_worker: unknown, _index: unknown, listener: GroupListener) => {
    const client = { ask: vi.fn(() => true), stop: vi.fn(), listener };
    mocks.clients.push(client);
    return client;
  },
}));
vi.mock('~/lib/map/hexValueLayer', async (original) => ({
  ...(await original<typeof import('~/lib/map/hexValueLayer')>()),
  createHexValueLayer: (id: string) => ({
    id,
    setValues: (values: Float32Array) => void mocks.setValues(id, values),
    setLook: (look: object) => void mocks.setLook(id, look),
  }),
}));
vi.mock('~/lib/map/hexOutlineLayer', () => ({
  createHexOutlineLayer: (id: string) => ({ id, setOutlines: mocks.setOutlines }),
}));

const { createGisLayers } = await import('~/lib/map/gisLayers');

const clients = mocks.clients as FakeClient[];
const HEX = hexAt([-0.12, 51.5], 5)!;
const HEXES: GroupHexes = {
  places: Uint32Array.of(HEX.place, HEX.place + 1),
  shapes: { corners: new Float32Array(), owners: new Uint32Array(), triangles: new Uint32Array() },
  values: Float32Array.of(150, 4, 1000, 0, 90, 2, 40, 0),
  found: Uint32Array.of(120, 30),
};
const COAST: GeoJSON.MultiLineString = { type: 'MultiLineString', coordinates: [] };
const BIRDS: MapLayer = { subject: { kind: 'recorded', group: 'Aves.class.Animalia' }, isOn: true, strength: 90 };
const LIFE: MapLayer = { subject: { kind: 'recorded', group: null }, isOn: false, strength: 90 };
const RECORDS: MapLayer = { subject: { kind: 'records' }, isOn: true, strength: 50 };
const BIRDS_ID = 'gis-Aves.class.Animalia';

/** A map that keeps its layers in order. */
function fakeMap(styleLayers: string[]) {
  const layers = [...styleLayers];
  const sources = new Set<string>();
  const map = {
    getCenter: () => ({ lng: 0, lat: 51 }),
    getZoom: () => 5,
    getCanvas: () => ({ clientWidth: 1200, clientHeight: 800 }),
    getBounds: () => ({ getWest: () => -1, getSouth: () => 51, getEast: () => 1, getNorth: () => 52 }),
    getLayer: (id: string) => layers.includes(id) || undefined,
    addLayer: ({ id }: { id: string }, above: string) => layers.splice(layers.indexOf(above), 0, id),
    removeLayer: (id: string) => layers.splice(layers.indexOf(id), 1),
    getSource: (id: string) => sources.has(id) || undefined,
    addSource: (id: string) => sources.add(id),
    removeSource: (id: string) => sources.delete(id),
  };
  return { map: map as unknown as MlMap, layers, sources };
}

const STYLE = ['spread-fill', 'drawn-inside'];
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp(styleLayers = STYLE) {
  const wanted = {
    layers: [BIRDS, LIFE, RECORDS] as MapLayer[],
    level: null as HexLevel | null,
    lit: null as ReadonlySet<number> | null,
    picked: [] as GridHex[],
    hovered: null as GridHex | null,
    isCoastShown: true,
    isUnderDots: false,
  };
  const onStatus = vi.fn();
  const options: GisLayersOptions = {
    layers: () => wanted.layers,
    level: () => wanted.level,
    lit: () => wanted.lit,
    picked: () => wanted.picked,
    hovered: () => wanted.hovered,
    isCoastShown: () => wanted.isCoastShown,
    isUnderDots: () => wanted.isUnderDots,
    colours: () => ({ accent: '#ff0000', bg: '#000000', text: '#ffffff', bare: '#808080' }),
    onStatus,
  };
  const fake = fakeMap(styleLayers);
  return { ...fake, wanted, onStatus, gis: createGisLayers(fake.map, options) };
}

/** A worker's answer to what it was last asked. */
const answer = (client: FakeClient) => client.listener.onHexes(HEXES, client.ask.mock.lastCall![0]);

beforeEach(() => {
  vi.stubGlobal('Worker', class {});
  clients.length = 0;
  [mocks.setLook, mocks.setValues, mocks.setOutlines].forEach((mock) => mock.mockReset());
  mocks.loadCoast.mockReset().mockResolvedValue(COAST);
  mocks.loadCatalogue.mockReset().mockResolvedValue({ index: INDEX, table: GROUPS, names: new Map() });
});
afterEach(() => vi.unstubAllGlobals());

describe('the stack', () => {
  it('loads the layers that are on and draws them in their order, under the coast', async () => {
    const { gis, layers, onStatus } = setUp();
    await gis.refresh();
    expect(clients.map(({ ask }) => ask.mock.lastCall![0])).toMatchObject([
      { group: 3, level: 5 },
      { group: 0, level: 5 },
    ]);
    expect(onStatus).toHaveBeenLastCalledWith('loading');
    clients.forEach(answer);
    expect(onStatus).toHaveBeenLastCalledWith('ready');
    await settle();
    expect(layers).toEqual([
      'gis-records',
      BIRDS_ID,
      'gis-coast-halo',
      'gis-coast',
      'spread-fill',
      'gis-outlines',
      'drawn-inside',
    ]);
    expect(mocks.setLook).toHaveBeenCalledWith(
      'gis-records',
      expect.objectContaining({ measure: 'records', opacity: 0.5 }),
    );
    expect(mocks.setLook).toHaveBeenCalledWith(BIRDS_ID, expect.objectContaining({ measure: 'step' }));
  });

  it('steps back under the dots', async () => {
    const { gis, wanted } = setUp();
    wanted.isUnderDots = true;
    await gis.refresh();
    clients.forEach(answer);
    await settle();
    expect(mocks.setLook.mock.calls.filter(([id]) => id === 'gis-records').at(-1)![1].opacity).toBeCloseTo(0.175);
  });

  it('lets go of a layer turned off, and asks nothing new of one that has the view', async () => {
    const { gis, wanted, layers, onStatus } = setUp();
    await gis.refresh();
    clients.forEach(answer);
    clients.forEach(({ ask }) => ask.mockReturnValue(false));
    wanted.layers = [BIRDS, LIFE];
    await gis.refresh();
    expect(clients[1]!.stop).toHaveBeenCalled();
    expect(layers).not.toContain('gis-records');
    expect(layers).toContain(BIRDS_ID);
    expect(onStatus).toHaveBeenLastCalledWith('ready');
  });

  it('draws faintly what is outside the selection', async () => {
    const { gis, wanted } = setUp();
    gis.dim();
    wanted.layers = [BIRDS];
    await gis.refresh();
    gis.dim();
    expect(mocks.setValues).not.toHaveBeenCalled();
    answer(clients[0]!);
    const faint = () => {
      const values = mocks.setValues.mock.lastCall![1] as Float32Array;
      return [values[3], values[7]];
    };
    expect(faint()).toEqual([0, 0]);
    wanted.lit = new Set([HEX.place]);
    gis.dim();
    expect(faint()).toEqual([0, 1]);
    mocks.setLook.mockReset();
    gis.recolour();
    expect(mocks.setLook).toHaveBeenCalledOnce();
  });

  it('says when a layer, or the list of groups, can’t be loaded', async () => {
    const { gis, onStatus } = setUp();
    mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
    await gis.refresh();
    expect(onStatus).toHaveBeenLastCalledWith('failed');
    expect(clients).toEqual([]);
    await gis.refresh();
    clients[0]!.listener.onFail();
    expect(onStatus).toHaveBeenLastCalledWith('failed');
  });

  it('draws the size the selection asks for', () => {
    const { gis, wanted } = setUp();
    expect(gis.level()).toBe(5);
    wanted.level = 3;
    expect(gis.level()).toBe(3);
  });
});

describe('the coast and outlines', () => {
  it('come and go with their switch, and do without a coastline that won’t load', async () => {
    const { gis, wanted, layers, sources } = setUp();
    await settle();
    expect(layers).toContain('gis-coast');
    wanted.isCoastShown = false;
    gis.coast();
    await settle();
    expect(layers).not.toContain('gis-coast');
    expect(sources.size).toBe(0);
    mocks.loadCoast.mockRejectedValue(new Error('offline'));
    const other = setUp();
    await settle();
    expect(other.layers).not.toContain('gis-coast');
  });

  it('outline the hexagon under the pointer and the picked ones', () => {
    const { gis, wanted } = setUp();
    expect(mocks.setOutlines).toHaveBeenLastCalledWith([]);
    wanted.picked = [HEX];
    wanted.hovered = HEX;
    gis.outline();
    expect(mocks.setOutlines).toHaveBeenLastCalledWith([
      expect.objectContaining({ colour: [1, 1, 1], width: 2 }),
      expect.objectContaining({ colour: [1, 0, 0], width: 3 }),
    ]);
  });

  it('wait for the map’s style, and go back on after a new one', async () => {
    const { gis, layers } = setUp([]);
    await gis.refresh();
    clients.forEach(answer);
    await settle();
    expect(layers).toEqual([]);
    layers.push(...STYLE);
    gis.redraw();
    expect(layers).toHaveLength(7);
  });
});

describe('stopping', () => {
  it('takes everything off the map', async () => {
    const { gis, layers } = setUp();
    await gis.refresh();
    clients.forEach(answer);
    await settle();
    gis.stop();
    expect(layers).toEqual(STYLE);
    expect(clients.every(({ stop }) => stop.mock.calls.length === 1)).toBe(true);
  });

  it('gives up what is still loading', async () => {
    const { gis, layers, onStatus } = setUp();
    const refreshed = gis.refresh();
    gis.stop();
    await refreshed;
    await settle();
    expect(clients).toEqual([]);
    expect(layers).toEqual(STYLE);
    mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
    const other = setUp();
    const failing = other.gis.refresh();
    other.gis.stop();
    await failing;
    expect(onStatus).not.toHaveBeenCalledWith('failed');
    expect(other.onStatus).not.toHaveBeenCalledWith('failed');
  });
});

describe('the basemap’s names', () => {
  const town = (properties: object, type = 'Point') => ({
    properties: { class: 'town', ...properties },
    geometry: { type, coordinates: [1, 52] },
  });
  const layers = [
    { id: 'land', type: 'background' },
    { id: 'names', type: 'symbol', source: 'omt', 'source-layer': 'place' },
  ];
  const mapWith = (styleLayers: object[], features: object[] = []) => {
    const setLayoutProperty = vi.fn();
    const map = { getStyle: () => ({ layers: styleLayers }), querySourceFeatures: () => features, setLayoutProperty };
    return { map: map as unknown as MlMap, setLayoutProperty };
  };

  it('give each town once, by its English name if it has one', () => {
    const features = [
      town({ name: 'Lincoln' }),
      town({ name: 'Lincoln' }),
      town({ name: 'Köln', 'name:en': 'Cologne', class: 'city' }),
      town({ name: 'Hamlet', class: 'village' }),
      town({ name: 'Shape' }, 'Polygon'),
      town({}),
      { ...town({ name: 'Null Island' }), geometry: { type: 'Point', coordinates: [] } },
    ];
    expect(townsOn(mapWith(layers, features).map)).toEqual([
      { name: 'Lincoln', place: [1, 52] },
      { name: 'Cologne', place: [1, 52] },
      { name: 'Null Island', place: [0, 0] },
    ]);
    expect(townsOn(mapWith(layers.slice(0, 1), features).map)).toEqual([]);
  });

  it('show and hide', () => {
    const { map, setLayoutProperty } = mapWith(layers);
    showNames(map, false);
    showNames(map, true);
    expect(setLayoutProperty.mock.calls).toEqual([
      ['names', 'visibility', 'none'],
      ['names', 'visibility', 'visible'],
    ]);
  });
});

it('gives the panels the map’s own colour for a step, grey with too few records', () => {
  expect(([1, 4] as const).map(stepColour)).toEqual(['var(--ramp-1)', 'var(--ramp-7)']);
  expect(stepColour(0)).toContain('--text-subtle');
});
