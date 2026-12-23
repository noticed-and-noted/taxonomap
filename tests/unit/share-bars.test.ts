// @vitest-environment jsdom
/** The share image's timeline bars, counted in the area it shows. */
import type { Hex } from '~/lib/map/occGrid';
import { openAddress } from './helpers/stores';

const monthCounts = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('~/lib/analyse/months', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/analyse/months')>()),
  recordsByMonth: async (filter: unknown) => {
    monthCounts.calls.push(filter);
    return Array<number>(12).fill(5);
  },
}));

/** Fresh stores for a URL, as a page load would give. */
async function loadAt(search: string) {
  await openAddress(`/${search}`);
  monthCounts.calls = [];
  return {
    ...(await import('~/stores/share-bars')),
    ...(await import('~/stores/spread')),
    ...(await import('~/stores/migration')),
    ...(await import('~/stores/analyse')),
  };
}

/** A square cell centred on a point. */
function cellAt(id: string, lng: number, lat: number): Hex {
  const ring = [
    [lng - 1, lat - 1],
    [lng + 1, lat - 1],
    [lng + 1, lat + 1],
    [lng - 1, lat - 1],
  ];
  return {
    type: 'Feature',
    properties: { id, level: 4, total: 9, home: true },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

const signal = new AbortController().signal;
const UK: readonly [number, number, number, number] = [-10, 45, 5, 60];

describe('loadShareBars', () => {
  it("counts Spread's cells in the area alone", async () => {
    const stores = await loadAt('?analyse=1&ak=5&av=spread&ayr=2001-2003&amin=1');
    await stores.loadShareBars(UK, signal);
    expect(stores.$shareBars.get()).toBeNull();
    stores.$loadedSpreadCells.set({
      tiles: [],
      hexes: new Map([
        ['uk', cellAt('uk', 0, 52)],
        ['china', cellAt('china', 110, 30)],
      ]),
      firstYears: new Map([
        ['uk', 2002],
        ['china', 2001],
      ]),
      countsBefore: new Map(),
      countsByYear: new Map([
        [2001, new Map([['china', 3]])],
        [2002, new Map([['uk', 3]])],
      ]),
    });
    await stores.loadShareBars(UK, signal);
    expect(stores.$shareBars.get()).toEqual([
      { value: 0, fresh: 0 },
      { value: 1, fresh: 1 },
      { value: 1, fresh: 0 },
    ]);
    await stores.loadShareBars(undefined, signal);
    expect(stores.$shareBars.get()![0]).toEqual({ value: 1, fresh: 1 });
  });

  it("counts Migration's months in the area from GBIF, with its baseline there too", async () => {
    const stores = await loadAt('?analyse=1&ak=5&ame=group');
    await stores.loadShareBars(UK, signal);
    expect(stores.$shareBars.get()).toBeNull();
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    stores.$migrationMonths.set({
      species: Array<number>(12).fill(1),
      baseline: Array<number>(12).fill(2),
      measure: 'group',
    });
    await stores.loadShareBars(undefined, signal);
    expect(monthCounts.calls).toHaveLength(0);
    expect(stores.$shareBars.get()![0]).toEqual({ value: 0.5, fresh: 0 });
    await stores.loadShareBars(UK, signal);
    expect(monthCounts.calls).toEqual([
      expect.objectContaining({ taxonKey: 5, geometry: expect.stringMatching(/^POLYGON/) }),
      expect.objectContaining({ taxonKey: 212, geometry: expect.stringMatching(/^POLYGON/) }),
    ]);
    expect(stores.$shareBars.get()).toHaveLength(12);
  });

  it('asks only for the species when its measure needs no baseline, and keeps nothing once cancelled', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    stores.$migrationMonths.set({ species: Array<number>(12).fill(1), baseline: null, measure: 'species' });
    await stores.loadShareBars(UK, signal);
    expect(monthCounts.calls).toHaveLength(1);
    // A group share with the group not yet known has nothing to ask for beside the species.
    stores.$migrationMonths.set({ species: Array<number>(12).fill(1), baseline: [], measure: 'group' });
    await stores.loadShareBars(UK, signal);
    expect(monthCounts.calls).toHaveLength(2);
    const cancelled = new AbortController();
    cancelled.abort();
    stores.$shareBars.set(null);
    await expect(stores.loadShareBars(UK, cancelled.signal)).rejects.toThrow();
    expect(stores.$shareBars.get()).toBeNull();
  });
});
