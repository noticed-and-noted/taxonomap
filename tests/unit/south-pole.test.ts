/** The ice over the South Pole, where the basemap's sea would be stretched to the pole. */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { coverSouthPole } from '~/lib/map/southPole';

const LAND = '#1a2b3c';
const background: LayerSpecification = { id: 'background', type: 'background' };
const water: LayerSpecification = { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water' };
const glacier: LayerSpecification = {
  id: 'landcover_glacier',
  type: 'fill',
  source: 'omt',
  'source-layer': 'landcover',
  maxzoom: 8,
  filter: ['==', ['get', 'subclass'], 'glacier'],
  paint: { 'fill-color': '#fafafa', 'fill-opacity': 0.5 },
};
const road: LayerSpecification = { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation' };

const styleOf = (...layers: LayerSpecification[]): StyleSpecification => ({ version: 8, sources: {}, layers });
const ids = ({ layers }: StyleSpecification) => layers.map(({ id }) => id);

describe('coverSouthPole', () => {
  it('lays land and then the basemap’s ice over its water and ice, under the rest', () => {
    const covered = coverSouthPole(styleOf(background, water, glacier, road), LAND);
    expect(ids(covered)).toEqual(['background', 'water', 'landcover_glacier', 'south-pole', 'south-pole-ice', 'road']);
    expect(covered.layers[3]).toMatchObject({ source: 'south-pole', paint: { 'fill-color': LAND } });
    expect(covered.layers[4]).toEqual({
      id: 'south-pole-ice',
      type: 'fill',
      source: 'south-pole',
      maxzoom: 8,
      paint: { 'fill-color': '#fafafa', 'fill-opacity': 0.5 },
    });
    expect(covered.sources).toHaveProperty('south-pole');
  });

  it('covers with land alone where the basemap draws no ice', () => {
    expect(ids(coverSouthPole(styleOf(background, water), LAND))).toEqual(['background', 'water', 'south-pole']);
  });

  it('leaves a basemap without water alone', () => {
    const imagery = styleOf(background, road);
    expect(coverSouthPole(imagery, LAND)).toBe(imagery);
  });
});
