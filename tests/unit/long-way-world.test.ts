/** The Long Way's board: the globe's cells, the baked data over them, dates and chance. */
import { dateLabel, dateOn, daylightHours, hasMonth, monthName } from '~/lib/long-way/calendar';
import { loadWildlife, loadWorld, unpackCells } from '~/lib/long-way/data';
import { cellAt, cellDistanceKm, cellsWithin, grid } from '~/lib/long-way/grid';
import { JOURNEYS, journeyOf } from '~/lib/long-way/journeys';
import { chance, hash, shuffled, weighted } from '~/lib/long-way/random';
import { between, distanceKm, eastNorth, toLngLat, toVector } from '~/lib/long-way/vectors';
import { baked, realTable } from './helpers/long-way';

describe('points on the globe', () => {
  it('turns places into vectors and back', () => {
    const [lng, lat] = toLngLat(toVector(-70, 40));
    expect(lng).toBeCloseTo(-70);
    expect(lat).toBeCloseTo(40);
  });

  it('measures a quarter of the way round', () => {
    expect(distanceKm(toVector(0, 0), toVector(90, 0))).toBeCloseTo(10_007.5, 0);
  });

  it('knows east and north, even at the pole', () => {
    expect(eastNorth(toVector(0, 0)).north[2]).toBeCloseTo(1);
    expect(eastNorth([0, 0, 1]).east).toEqual([0, 1, 0]);
  });

  it('finds the middle of a way, and stays put on none', () => {
    expect(toLngLat(between(toVector(0, 0), toVector(40, 0), 0.5))[0]).toBeCloseTo(20);
    const point = toVector(5, 5);
    expect(between(point, point, 0.5)).toBe(point);
  });
});

describe('the board', () => {
  it('covers the globe with 5,762 cells of much the same size, 12 of them pentagons', () => {
    expect(grid()).toHaveLength(5762);
    expect(grid().filter((cell) => cell.neighbours.length === 5)).toHaveLength(12);
    expect(grid().every((cell) => cell.corners.length === cell.neighbours.length)).toBe(true);
    const widths = grid().flatMap((cell) => cell.neighbours.map((other) => cellDistanceKm(cell.index, other)));
    expect(Math.min(...widths)).toBeGreaterThan(290);
    expect(Math.max(...widths)).toBeLessThan(360);
  });

  it('keeps the numbering that saved games, links and baked data rely on', () => {
    expect(cellAt(toVector(-1.6, 55.6)).index).toBe(247);
    expect(cellAt(toVector(175.5, -38)).index).toMatchInlineSnapshot(`2363`);
  });

  it('finds the cell a point is in from wherever it starts looking', () => {
    const point = toVector(20.5, -32.5);
    expect(cellAt(point, 5000)).toBe(cellAt(point));
  });

  it('gathers the rings around a cell', () => {
    const hexagon = grid().find((cell) => cell.neighbours.length === 6 && cell.lat < 5 && cell.lat > -5)!;
    expect(cellsWithin(hexagon.index, 0).size).toBe(1);
    expect(cellsWithin(hexagon.index, 2).size).toBe(19);
  });
});

describe('dates on the way', () => {
  const tern = journeyOf('tern');

  it('counts days into months and over the new year', () => {
    expect(dateLabel(tern, 0)).toBe('1 August');
    expect(dateOn(tern, 31)).toEqual({ month: 9, day: 1 });
    expect(dateOn(tern, 153)).toEqual({ month: 1, day: 1 });
    expect(monthName(12)).toBe('December');
  });

  it('reads months from their bits', () => {
    expect(hasMonth(0b1000_0000, 8)).toBe(true);
    expect(hasMonth(0b1000_0000, 9)).toBe(false);
    expect(hasMonth(undefined, 8)).toBe(false);
  });

  it('gives long days in a northern August, none in a polar winter and all day at the other pole', () => {
    expect(daylightHours(tern, 0, 55)).toBeGreaterThan(15);
    expect(daylightHours(tern, 142, 80)).toBe(0);
    expect(daylightHours(tern, 142, -80)).toBe(24);
  });
});

describe('chance', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(hash(1, 'wind')).toBe(hash(1, 'wind'));
    expect(chance(1, 'wind')).not.toBe(chance(2, 'wind'));
  });

  it('spreads evenly', () => {
    const rolls = Array.from({ length: 2000 }, (_item, index) => chance('spread', index));
    expect(rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length).toBeCloseTo(0.5, 1);
  });

  it('shuffles without losing anything', () => {
    expect(shuffled([1, 2, 3, 4], 'cards').toSorted()).toEqual([1, 2, 3, 4]);
  });

  it('picks by weight, and nothing when nothing weighs', () => {
    const items = [
      { id: 'never', weight: 0 },
      { id: 'often', weight: 3 },
      { id: 'seldom', weight: 1 },
    ];
    expect(weighted(items, 0)?.id).toBe('often');
    expect(weighted(items, 0.9)?.id).toBe('seldom');
    expect(weighted([items[0]!], 0.5)).toBeUndefined();
  });
});

describe('the baked data', () => {
  it('reads cells and months from their steps', () => {
    expect(unpackCells('')).toEqual(new Map());
    expect(unpackCells('a.1 2.74')).toEqual(
      new Map([
        [10, 1],
        [12, 256],
      ]),
    );
  });

  it.each(JOURNEYS.map((journey) => journey.id))('has food, trouble and company for the %s', (id) => {
    const { wildlife, journey, world } = realTable(id);
    expect(wildlife.kin.size).toBeGreaterThan(100);
    expect(wildlife.species.some((species) => species.role === 'food')).toBe(true);
    expect(wildlife.species.some((species) => species.role === 'hunter')).toBe(true);
    expect(wildlife.species.every((species) => species.months.size > 0)).toBe(true);
    expect(world.name(cellAt(toVector(journey.from.lng, journey.from.lat)).index)).toBeTruthy();
  });

  it('knows land from sea, ice, weather and names', () => {
    const { world } = realTable('tern');
    const cellOf = (lng: number, lat: number) => cellAt(toVector(lng, lat)).index;
    expect(world.land[cellOf(5, 23)]).toBe(9);
    expect(world.land[cellOf(-30, 30)]).toBe(0);
    expect(hasMonth(world.ice.get(cellOf(-40, -70)), 9)).toBe(true);
    expect(world.climate(7, 5, 23).celsius).toBeGreaterThan(30);
    // The trade winds blow from the north-east.
    expect(world.climate(7, -30, 15).east).toBeLessThan(-3);
    expect(world.climate(1, 179.9, 89.9).celsius).toBeLessThan(-15);
    expect(world.name(cellOf(3, 56))).toContain('North Sea');
    expect(world.coast.length).toBeGreaterThan(50);
  });

  it('names a cell nobody has named', () => {
    const { world } = realTable('tern');
    expect(grid().map((cell) => world.name(cell.index))).toContain('nowhere with a name');
  });
});

describe('loading', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tries again after a failure, then keeps what it loaded', async () => {
    const fetching = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockImplementation((url: string) =>
        Promise.resolve({
          ok: true,
          json: () => JSON.parse(baked(url.slice('/data/long-way/'.length, -'.json'.length))),
        }),
      );
    vi.stubGlobal('fetch', fetching);
    await expect(loadWorld()).rejects.toThrow('503');
    expect((await loadWorld()).land).toHaveLength(5762);
    await loadWorld();
    expect(fetching).toHaveBeenCalledTimes(2);
    expect((await loadWildlife('monarch')).species.length).toBeGreaterThan(20);
  });
});
