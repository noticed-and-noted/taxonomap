import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { buildStyle, EMPTY } from '~/lib/map/style';
import { southPoleGround } from '~/lib/map/southPole';

const COLORS = { accent: '#a', accentContrast: '#c', bg: '#b', land: '#l', text: '#t' };
const DATA = { hexes: null, selected: EMPTY, near: EMPTY };
const ICE = { 'fill-color': '#fafafa', 'fill-opacity': 0.8 };
const iceLayer: LayerSpecification = {
  id: 'landcover_glacier',
  type: 'fill',
  source: 'omt',
  'source-layer': 'landcover',
  paint: ICE,
};
const iceBase: StyleSpecification = {
  version: 8,
  sources: { omt: { type: 'vector', url: 'https://base.test' } },
  layers: [
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water' },
    iceLayer,
    { id: 'place_city', type: 'symbol', source: 'omt', 'source-layer': 'place' },
  ],
};
const ids = (style: Pick<StyleSpecification, 'layers'>) => style.layers.map(({ id }) => id);

describe('southPoleGround', () => {
  it('covers the end of the tiles with land, then ice as the basemap draws it', () => {
    const { sources, layers } = southPoleGround([iceLayer], '#l');
    expect(layers.map((layer) => layer.type === 'fill' && layer.paint)).toEqual([{ 'fill-color': '#l' }, ICE]);
    const { data } = sources['south-pole'] as { data: GeoJSON.Polygon };
    const latitudes = data.coordinates[0]!.map((corner) => corner[1]!);
    // The tiles end at 85.0511° south: the ground must cross that to be stretched to the pole.
    expect([Math.min(...latitudes), Math.max(...latitudes)]).toEqual([-90, -85]);
  });

  it('adds nothing to a basemap without ice', () => {
    expect(southPoleGround([], '#l')).toEqual({ sources: {}, layers: [] });
  });
});

describe('buildStyle at the South Pole', () => {
  it('puts the ground over the water and under the data', async () => {
    const style = await buildStyle('plain', 'light', COLORS, DATA, async () => iceBase);
    expect(ids(style).slice(0, 5)).toEqual([
      'water',
      'landcover_glacier',
      'south-pole-land',
      'south-pole-ice',
      'occ-fill',
    ]);
    expect(style.sources).toHaveProperty('south-pole');
  });

  it('leaves satellite pictures as they are', async () => {
    const style = await buildStyle('satellite', 'dark', COLORS, DATA, async () => iceBase);
    expect(ids(style)).not.toContain('south-pole-land');
    expect(style.sources).not.toHaveProperty('south-pole');
  });
});
