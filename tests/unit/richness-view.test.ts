/** What the richness map shows for a zoom, a group and a colouring. */
import { coloursFor, hexLevelAt, pickedLevel, speciesBins, stepColours, type RichnessSize } from '~/lib/richness/view';

const RAMP = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

describe('hexLevelAt', () => {
  const levelsAt = (size: RichnessSize) => [1, 3, 5, 7].map((zoom) => hexLevelAt(48.8, zoom, size));

  it('draws finer hexes closer in, left to itself', () => {
    expect(levelsAt('auto')).toEqual([2, 3, 4, 5]);
  });

  it('keeps to the size picked, or the next one up that can be seen', () => {
    expect(levelsAt('2')).toEqual([2, 2, 2, 2]);
    expect(levelsAt('4')).toEqual([2, 3, 4, 4]);
    expect(hexLevelAt(48.8, 5, 'auto')).toBe(4);
    expect(hexLevelAt(48.8, 5, '5')).toBe(5);
  });
});

it('knows the resolution of a picked size', () => {
  expect([pickedLevel('auto'), pickedLevel('5')]).toEqual([undefined, 5]);
});

describe('speciesBins', () => {
  it('scale with the hex and round to tidy numbers', () => {
    expect(speciesBins(300, 3)).toEqual([30, 75, 120, 170, 210, 260]);
    expect(speciesBins(300, 2).at(-1)).toBe(380);
  });

  it('still rise for a small group', () => {
    expect(speciesBins(2, 3)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('coloursFor', () => {
  it('spreads the steps along the ramp, each in its own bin', () => {
    const { colours, bins, isByStep } = coloursFor('recorded', RAMP, [1]);
    expect(isByStep).toBe(true);
    const colourOf = (step: number) => colours[bins.filter((least) => step >= least).length];
    expect([1, 2, 3, 4].map(colourOf)).toEqual(stepColours(RAMP));
    expect(stepColours(RAMP)).toEqual(['a', 'c', 'e', 'g']);
  });

  it('gives species the whole ramp', () => {
    expect(coloursFor('species', RAMP, [1, 2])).toEqual({ colours: RAMP, bins: [1, 2], isByStep: false });
  });
});
