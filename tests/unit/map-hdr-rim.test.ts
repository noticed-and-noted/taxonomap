/** Where the globe's rim is on the canvas. */
import type { Projection } from '~/lib/map/hdr/dotPass';
import { globeRim } from '~/lib/map/hdr/rim';

/** A matrix that draws the globe at half the canvas's height, seen from far away. */
const FAR = [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0.2, 0, 0, 1];

const projectionWith = (clippingPlane: number[]) => ({ mainMatrix: FAR, clippingPlane }) as unknown as Projection;

it('is the whole globe’s edge from far away', () => {
  const rim = globeRim(projectionWith([0, 0, 2, 0]), 400, 400);
  expect(rim.x).toBeCloseTo(240);
  expect(rim.y).toBeCloseTo(200);
  expect(rim.radius).toBeCloseTo(100);
});

it('is a smaller circle from close by, whichever way the globe faces', () => {
  expect(globeRim(projectionWith([0, 0, 1, -0.6]), 400, 400).radius).toBeCloseTo(80);
  expect(globeRim(projectionWith([0, 1, 0, -0.6]), 400, 400).y).toBeCloseTo(140);
});
