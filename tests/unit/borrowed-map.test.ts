// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('~/stores/fly-to-taxa', () => ({ flyToRecords: vi.fn() }));

const load = async () => ({
  ...(await import('~/stores/borrowed-map')),
  ...(await import('~/stores/explorer')),
  ...(await import('~/stores/map-messages')),
});

beforeEach(() => {
  vi.resetModules();
  window.history.replaceState(null, '', '/?taxon=212&base=satellite&view=10.00,50.00,4.0');
});
afterEach(() => window.history.replaceState(null, '', '/'));

it('lends the map without its filters, and gives them back on leaving', async () => {
  const map = await load();
  window.history.replaceState(null, '', '/play/four-of-a-kind/');
  const giveBack = map.borrowMap();
  expect(map.$taxonKeys.get()).toEqual([]);
  expect(map.$mapView.get()).toEqual(map.DEFAULT_VIEW);
  expect(map.$basemap.get()).toBe('satellite');
  expect(map.$mapMode.get()).toBe('look');
  expect(map.$flyTo.get()).toMatchObject({ kind: 'point' });

  map.lightUp([30, 4]);
  expect(map.$taxonKeys.get()).toEqual([4, 30]);

  document.dispatchEvent(Object.assign(new Event('astro:before-preparation'), { to: new URL('/', location.href) }));
  expect(map.$taxonKeys.get()).toEqual([212]);
  expect(map.$mapView.get()).toEqual({ lng: 10, lat: 50, zoom: 4 });
  expect(map.$mapMode.get()).toBe('explore');

  // Already given back: a later choice on the map stays.
  map.$taxonKeys.set([5]);
  giveBack();
  expect(map.$taxonKeys.get()).toEqual([5]);
});
