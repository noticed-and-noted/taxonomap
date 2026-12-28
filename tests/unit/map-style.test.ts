/** The map's style: our layers spliced into each kind of basemap, and the GeoJSON helpers. */
import type { Map as MlMap, MapGeoJSONFeature, StyleSpecification } from 'maplibre-gl';
import {
  atmosphereBlend,
  buildStyle,
  drawOverlay,
  EMPTY,
  fetchStyle,
  fillColor,
  hexFillColor,
  geometryOf,
  nearGeoJson,
  selectedGeoJson,
  spreadFillColor,
} from '~/lib/map/style';
import { MAX_LEVEL } from '~/lib/map/occGrid';
import { rampColors, thresholdsAt } from '~/lib/ramp';
import { json, stubNetwork } from './helpers/network';

const COLORS = { accent: '#a', accentContrast: '#c', bg: '#b', land: '#l', text: '#t' };
const CELLS: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { id: '3:0,0', total: 4, home: true },
      geometry: { type: 'Point', coordinates: [0, 0] },
    },
  ],
};
const HEXES = { url: 'hexes://1/0/{z}/{x}/{y}', level: 6 };
const DATA = { hexes: HEXES, selected: EMPTY, near: EMPTY };

const vectorBase: StyleSpecification = {
  version: 8,
  sources: { omt: { type: 'vector', url: 'https://base.test' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'road_major', type: 'line', source: 'omt', 'source-layer': 'transportation' },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water' },
    { id: 'place_city', type: 'symbol', source: 'omt', 'source-layer': 'place' },
    { id: 'place_country', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 1 },
  ],
};

const ids = (style: StyleSpecification) => style.layers.map((styleLayer) => styleLayer.id);
const layer = (style: StyleSpecification, id: string) =>
  style.layers.find((styleLayer) => styleLayer.id === id) as Record<string, unknown>;

describe('buildStyle', () => {
  it('puts the data under the basemap labels and selections on top', async () => {
    const style = await buildStyle('plain', 'dark', COLORS, DATA, async () => vectorBase);
    expect(ids(style)).toEqual([
      'background',
      'road_major',
      'water',
      'occ-fill',
      'occ-next-fill',
      'spread-fill',
      'place_city',
      'place_country',
      'hover-line',
      'rated-line',
      'selected-line',
      'near-area',
      'near-edge',
      'near-pin',
      'areas-fill',
      'areas-edge',
      'areas-draft',
      'areas-corner',
      'areas-name',
      'record-area',
      'record-edge',
      'selected-record',
    ]);
    expect(Object.keys(style.sources)).toEqual([
      'omt',
      'occ',
      'occ-next',
      'spread',
      'hover',
      'selected',
      'near',
      'areas',
    ]);
    expect(style.projection).toEqual({ type: 'globe' });
  });

  it('keeps roads under the data when a label layer comes before them', async () => {
    const [background, road, water, ...labels] = vectorBase.layers;
    const labelFirst = { ...vectorBase, layers: [background!, ...labels, road!, water!] };
    const style = await buildStyle('plain', 'dark', COLORS, DATA, async () => labelFirst);
    expect(ids(style).slice(0, 4)).toEqual(['background', 'road_major', 'water', 'occ-fill']);
  });

  it('themes the basemap: background, label colours, and roads and minor labels only up close', async () => {
    const style = await buildStyle('plain', 'dark', COLORS, DATA, async () => vectorBase);
    expect(layer(style, 'background')['paint']).toEqual({ 'background-color': '#l' });
    expect(layer(style, 'road_major')['minzoom']).toBe(8);
    expect(layer(style, 'water')['minzoom']).toBeUndefined();
    expect(layer(style, 'place_city')['minzoom']).toBe(5);
    expect(layer(style, 'place_country')['minzoom']).toBe(1);
    expect(layer(style, 'place_city')['paint']).toMatchObject({ 'text-color': '#t', 'text-halo-color': '#b' });
  });

  it('sinks water to the page background on the dark style only', async () => {
    const dark = await buildStyle('plain', 'dark', COLORS, DATA, async () => vectorBase);
    const light = await buildStyle('plain', 'light', COLORS, DATA, async () => vectorBase);
    expect(layer(dark, 'water')['paint']).toEqual({ 'fill-color': '#b' });
    expect(layer(light, 'water')['paint']).toBeUndefined();
  });

  it('draws the HDR mode’s black map: land of one colour, a line for the coast, and dimmer names', async () => {
    const withPark = {
      ...vectorBase,
      layers: [
        ...vectorBase.layers,
        {
          id: 'park',
          type: 'fill',
          source: 'omt',
          'source-layer': 'park',
          paint: { 'fill-color': '#0f0', 'fill-pattern': 'trees' },
        },
        { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover' },
      ],
    } as StyleSpecification;
    const night = { ...COLORS, coast: '#c', nameOpacity: 0.6 };
    const style = await buildStyle('plain', 'dark', night, DATA, async () => withPark);
    expect(ids(style).slice(0, 5)).toEqual(['background', 'road_major', 'water', 'coast', 'park']);
    expect(layer(style, 'water')['paint']).toEqual({ 'fill-color': '#b' });
    for (const land of ['park', 'wood']) expect(layer(style, land)['paint']).toEqual({ 'fill-color': '#l' });
    expect(layer(style, 'road_major')['paint']).toEqual({ 'line-color': '#c', 'line-opacity': 0.5 });
    expect(layer(style, 'coast')).toMatchObject({ 'source-layer': 'water', paint: { 'line-color': '#c' } });
    expect(layer(style, 'place_city')['paint']).toMatchObject({ 'text-opacity': 0.6 });
  });

  it('hides the place names when asked, on any basemap', async () => {
    for (const basemap of ['plain', 'satellite'] as const) {
      const shown = await buildStyle(basemap, 'dark', COLORS, DATA, async () => vectorBase);
      const hidden = await buildStyle(basemap, 'dark', { ...COLORS, hasNames: false }, DATA, async () => vectorBase);
      expect(ids(hidden)).toEqual(ids(shown));
      expect(layer(shown, 'place_city')['layout']).not.toMatchObject({ visibility: 'none' });
      expect(layer(hidden, 'place_city')['layout']).toMatchObject({ visibility: 'none' });
    }
  });

  it('draws the coast of water with a filter, or in a source of its own', async () => {
    const water = { id: 'water', type: 'fill', source: 'sea', filter: ['==', 'class', 'ocean'] };
    const base = { ...vectorBase, layers: [water] } as unknown as StyleSpecification;
    const style = await buildStyle('plain', 'dark', { ...COLORS, coast: '#c' }, DATA, async () => base);
    expect(layer(style, 'coast')).toMatchObject({ source: 'sea', filter: water.filter });
  });

  it('lifts the dark style’s near-black land fills to the land colour, leaving other fills', async () => {
    const withFills = {
      ...vectorBase,
      layers: [
        ...vectorBase.layers,
        { id: 'glacier', type: 'fill', source: 'omt', 'source-layer': 'landcover' },
        { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#0f0' } },
      ],
    } as StyleSpecification;
    const dark = await buildStyle('plain', 'dark', COLORS, DATA, async () => withFills);
    expect(layer(dark, 'glacier')['paint']).toEqual({ 'fill-color': '#l' });
    expect(layer(dark, 'park')['paint']).toEqual({ 'fill-color': '#0f0' });
  });

  it('asks for the theme’s vector style', async () => {
    const asked: string[] = [];
    await buildStyle('plain', 'light', COLORS, DATA, async (url) => (asked.push(url), vectorBase));
    expect(asked).toEqual(['https://tiles.openfreemap.org/styles/positron']);
  });

  it('draws raster basemaps under the data, with the plain map’s labels on top', async () => {
    const asked: string[] = [];
    const style = await buildStyle('satellite', 'dark', COLORS, DATA, async (url) => (asked.push(url), vectorBase));
    expect(asked).toEqual(['https://tiles.openfreemap.org/styles/dark']);
    expect(ids(style).slice(0, 7)).toEqual([
      'background',
      'base',
      'occ-fill',
      'occ-next-fill',
      'spread-fill',
      'place_city',
      'place_country',
    ]);
    expect(style.sources['base']).toMatchObject({ type: 'raster', tileSize: 256 });
    expect(layer(style, 'place_city')['paint']).toMatchObject({ 'text-color': '#t', 'text-halo-color': '#b' });
  });

  it('draws raster basemaps without labels when the vector style cannot load', async () => {
    const style = await buildStyle('satellite', 'dark', COLORS, DATA, async () => null);
    expect(ids(style).slice(0, 3)).toEqual(['background', 'base', 'occ-fill']);
    expect(style.glyphs).toMatch(/openfreemap/);
  });

  it('puts the data on top of a basemap without labels', async () => {
    const unlabelled = {
      ...vectorBase,
      layers: vectorBase.layers.filter((styleLayer) => styleLayer.type !== 'symbol'),
    };
    const style = await buildStyle('plain', 'dark', COLORS, DATA, async () => unlabelled);
    expect(ids(style).slice(0, 3)).toEqual(['background', 'road_major', 'water']);
    expect(ids(style).indexOf('occ-fill')).toBe(3);
  });

  it('falls back to a plain background when the vector style cannot load', async () => {
    const style = await buildStyle('plain', 'dark', COLORS, DATA, async () => null);
    expect(ids(style).slice(0, 2)).toEqual(['background', 'occ-fill']);
    expect(style.sources['base']).toBeUndefined();
  });

  it('hides the layers of the sources that start empty, and shows those that hold something', async () => {
    const visibility = async (data: typeof DATA) => {
      const style = await buildStyle('plain', 'dark', COLORS, data, async () => null);
      return Object.fromEntries(
        style.layers.map((styleLayer) => [styleLayer.id, styleLayer.layout?.visibility ?? 'visible']),
      );
    };
    expect(await visibility(DATA)).toMatchObject({
      'occ-fill': 'visible',
      'occ-next-fill': 'none',
      'spread-fill': 'none',
      'hover-line': 'none',
      'selected-line': 'none',
      'selected-record': 'none',
      'near-pin': 'none',
    });
    const near = await visibility({ ...DATA, near: nearGeoJson({ lat: 1, lng: 2 }, 5) });
    expect(near).toMatchObject({ 'near-area': 'visible', 'near-pin': 'visible', 'selected-line': 'none' });
  });

  it('starts the sources from the data given', async () => {
    const selected = selectedGeoJson({
      ring: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    });
    const style = await buildStyle('plain', 'dark', COLORS, { ...DATA, selected }, async () => null);
    // Tiles twice as wide as the grid's own, so more is drawn past the view's edges.
    expect(style.sources['occ']).toMatchObject({ type: 'vector', tiles: [HEXES.url], maxzoom: 5 });
    expect(style.sources['selected']).toEqual({ type: 'geojson', data: selected });
  });

  it('starts with empty hex tiles, which no map answers for, before there are any hexes', async () => {
    const style = await buildStyle('plain', 'dark', COLORS, { ...DATA, hexes: null }, async () => null);
    expect(style.sources['occ']).toEqual(style.sources['occ-next']);
  });
});

describe('fillColor', () => {
  it('bins cell counts by the grid level’s thresholds, as the legend does', () => {
    const steps = (level: number) => (fillColor(level) as unknown[]).filter((value) => typeof value === 'number');
    expect(steps(6)).toEqual(thresholdsAt(6));
    expect(steps(2)).toEqual(thresholdsAt(2));
    expect(fillColor(6).slice(0, 2)).toEqual(['step', ['get', 'total']]);
  });

  it("scales each cell's records first when asked", () => {
    expect(fillColor(6, 2)[1]).toEqual(['*', ['get', 'total'], 2]);
  });
});

describe('hexFillColor', () => {
  it("bins each cell by its own level, so cells kept while another level loads don't change colour", () => {
    const [operator, property, ...branches] = hexFillColor(2, 1_000) as unknown[];
    expect([operator, property]).toEqual(['match', ['get', 'level']]);
    expect(branches[branches.indexOf(3) + 1]).toEqual(fillColor(3, 2, 1_000));
    // The finest level is the fallback a match expression needs.
    expect(branches.at(-1)).toEqual(fillColor(MAX_LEVEL, 2, 1_000));
    expect(branches).toHaveLength(2 * MAX_LEVEL + 1);
  });
});

describe('map GeoJSON', () => {
  it('draws the near-me pin and its circle', () => {
    expect(nearGeoJson(null, 2)).toBe(EMPTY);
    const collection = nearGeoJson({ lat: 51.5, lng: -0.1 }, 2);
    expect(collection.features.map((feature) => feature.geometry.type)).toEqual(['Polygon', 'Point']);
  });

  it('outlines the selected cell', () => {
    expect(selectedGeoJson(null)).toBe(EMPTY);
    const ratedRing: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ];
    expect(selectedGeoJson(null, null, ratedRing).features[0]!.properties).toEqual({ part: 'rated' });
  });

  it('marks the expanded record, with or without a selected cell', () => {
    const point: GeoJSON.Point = { type: 'Point', coordinates: [-0.1, 51.5] };
    expect(selectedGeoJson(null, { point, area: null }).features).toEqual([
      { type: 'Feature', properties: { part: 'record' }, geometry: point },
    ]);
  });

  it('draws the record’s area under its dot', () => {
    const point: GeoJSON.Point = { type: 'Point', coordinates: [0, 0] };
    const area: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    };
    const geometries = selectedGeoJson(null, { point, area }).features.map((feature) => feature.geometry);
    expect(geometries).toEqual([area, point]);
  });

  it('reads a hex feature into its ring, WKT and count', () => {
    const square = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ];
    const feature = (geometry: GeoJSON.Geometry, total?: number) =>
      ({ geometry, properties: total === undefined ? {} : { total } }) as unknown as MapGeoJSONFeature;
    const hex = feature({ type: 'Polygon', coordinates: [square] }, 42);
    const geometry = geometryOf(hex);
    expect(geometry).toMatchObject({ tileTotal: 42, wkt: 'POLYGON((0 0,1 0,1 1,0 1,0 0))' });
    // Built once per feature: the map asks it of every cell on every draw.
    expect(geometryOf(hex)).toBe(geometry);
    expect(geometryOf(feature({ type: 'MultiPolygon', coordinates: [[square]] }))?.tileTotal).toBe(0);
    expect(geometryOf(feature({ type: 'Point', coordinates: [0, 0] }))).toBeNull();
    expect(
      geometryOf(
        feature({
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 1],
              [0, 0],
            ],
          ],
        }),
      ),
    ).toBeNull();
  });
});

describe('fetchStyle', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches each style once, and is null when it cannot be loaded', async () => {
    const calls = stubNetwork((url) =>
      url.pathname === '/ok' ? vectorBase : url.pathname === '/bad' ? json({}, 500) : undefined,
    );
    await expect(fetchStyle('https://style.test/ok')).resolves.toEqual(vectorBase);
    await fetchStyle('https://style.test/ok');
    await expect(fetchStyle('https://style.test/bad')).resolves.toBeNull();
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await expect(fetchStyle('https://style.test/down')).resolves.toBeNull();
    expect(calls.filter((url) => url.pathname === '/ok')).toHaveLength(1);
  });
});

describe('spreadFillColor', () => {
  it('colours new cells with the lightest ramp stop and earlier ones with a dark one', () => {
    const [, , , newColour, beforeColour] = spreadFillColor() as unknown[];
    expect(newColour).not.toBe(beforeColour);
  });

  it('uses a darker stop for new cells on paper, where the lightest fades into the page', () => {
    /** The first-records colour for new cells: the `match` that ends the expression. */
    const newCellColour = (theme: 'dark' | 'light') => {
      const byFirstRecord = (spreadFillColor(theme) as unknown[]).at(-1) as unknown[];
      return byFirstRecord[3];
    };
    expect(newCellColour('dark')).toBe(rampColors().at(-1));
    expect(newCellColour('light')).toBe(rampColors()[4]);
  });
});

describe('drawOverlay', () => {
  function fakeMap({ hasSource = true, hasLayers = true } = {}) {
    const setData = vi.fn();
    const setLayoutProperty = vi.fn();
    const map = {
      getSource: () => (hasSource ? { setData } : undefined),
      getLayer: () => (hasLayers ? {} : undefined),
      setLayoutProperty,
    } as unknown as MlMap;
    return { map, setData, setLayoutProperty };
  }

  it('shows a source’s layers while it holds something, and hides them once it is empty', () => {
    const { map, setData, setLayoutProperty } = fakeMap();
    const pin = nearGeoJson({ lat: 1, lng: 2 }, 5);
    drawOverlay(map, 'near', pin);
    expect(setData).toHaveBeenLastCalledWith(pin);
    expect(setLayoutProperty).toHaveBeenLastCalledWith('near-pin', 'visibility', 'visible');
    drawOverlay(map, 'near', EMPTY);
    expect(setLayoutProperty).toHaveBeenLastCalledWith('near-pin', 'visibility', 'none');
  });

  it('leaves the hexes’ own layer alone, and a style without the source or its layers', () => {
    const hexes = fakeMap();
    drawOverlay(hexes.map, 'occ', CELLS);
    expect(hexes.setData).toHaveBeenCalledWith(CELLS);
    expect(hexes.setLayoutProperty).not.toHaveBeenCalled();
    const unready = fakeMap({ hasSource: false });
    drawOverlay(unready.map, 'hover', EMPTY);
    expect(unready.setLayoutProperty).not.toHaveBeenCalled();
    const withoutLayers = fakeMap({ hasLayers: false });
    drawOverlay(withoutLayers.map, 'hover', EMPTY);
    expect(withoutLayers.setLayoutProperty).not.toHaveBeenCalled();
  });
});

describe('atmosphereBlend', () => {
  const stopsOf = (fillsFromZoom?: number) => (atmosphereBlend(fillsFromZoom) as unknown[]).slice(3) as number[];

  it('fades out by zoom 7 where the globe never fills the canvas before', () => {
    expect(stopsOf()).toEqual([0, 0.6, 5, 0.2, 7, 0]);
    expect(stopsOf(8)).toEqual([0, 0.6, 5, 0.2, 7, 0]);
  });

  it('is off just after the globe fills the canvas, unchanged until then', () => {
    const early = stopsOf(2.5);
    expect(early.map((value) => Number(value.toFixed(4)))).toEqual([0, 0.6, 2.5, 0.4, 2.51, 0]);
    const late = stopsOf(6);
    expect(late.map((value) => Number(value.toFixed(4)))).toEqual([0, 0.6, 5, 0.2, 6, 0.1, 6.01, 0]);
  });
});
