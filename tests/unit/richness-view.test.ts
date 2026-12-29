/** What the richness map shows for a zoom, a group and a colouring. */
import { gridLevel } from '~/lib/map/occGrid';
import { coloursFor, hexLevelAt, pickedLevel, speciesBins, stepColours, type RichnessSize } from '~/lib/richness/view';

const RAMP = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

describe('hexLevelAt', () => {
  const viewAt = (zoom: number) => ({ lat: 48.8, zoom, width: 1200, height: 800 });
  const levelsAt = (size: RichnessSize) => [1, 3, 5, 9].map((zoom) => hexLevelAt(viewAt(zoom), size));

  it('draws the hexagons Explore does, left to itself, as far as the maps go', () => {
    expect(levelsAt('auto')).toEqual([2, 3, 5, 6]);
    expect(hexLevelAt(viewAt(4), 'auto')).toBe(gridLevel(4, 48.8, 1200, 800));
  });

  it('keeps to the size picked, or the next one up that can be seen', () => {
    expect(levelsAt('2')).toEqual([2, 2, 2, 2]);
    expect(levelsAt('4')).toEqual([2, 4, 4, 4]);
    expect(levelsAt('6')).toEqual([2, 4, 6, 6]);
  });
});

it('knows the level of a picked size', () => {
  expect([pickedLevel('auto'), pickedLevel('5')]).toEqual([undefined, 5]);
});

describe('speciesBins', () => {
  it('scale with the hex and round to tidy numbers', () => {
    expect(speciesBins(300, 4)).toEqual([30, 75, 120, 170, 210, 260]);
    expect(speciesBins(300, 2).at(-1)).toBe(460);
  });

  it('still rise for a small group', () => {
    expect(speciesBins(2, 4)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('coloursFor', () => {
  it('spreads the steps along the ramp, each in its own bin', () => {
    const { colours, bins, measure } = coloursFor('recorded', RAMP, [1]);
    expect(measure).toBe('step');
    const colourOf = (step: number) => colours[bins.filter((least) => step >= least).length];
    expect([1, 2, 3, 4].map(colourOf)).toEqual(stepColours(RAMP));
    expect(stepColours(RAMP)).toEqual(['a', 'c', 'e', 'g']);
  });

  it('gives species the whole ramp', () => {
    expect(coloursFor('species', RAMP, [1, 2])).toEqual({ colours: RAMP, bins: [1, 2], measure: 'species' });
  });
});
