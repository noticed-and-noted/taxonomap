/** Patient Zero's world: the globe's cells, the baked data over them, who can live where, and the ways by sea. */
import { dragged, headingOnCanvas, pointUnder, projector, turnedTowards } from '~/lib/long-way/globe';
import { cellAt, cellsWithin, grid } from '~/lib/long-way/grid';
import { chance, shuffled, weighted } from '~/lib/long-way/random';
import { between, distanceKm, eastNorth, toLngLat, toVector } from '~/lib/long-way/vectors';
import { climateFit, fits, isHome } from '~/lib/patient-zero/habitat';
import { INVADERS, invaderOf } from '~/lib/patient-zero/invaders';
import { routeKm, seaRoute } from '~/lib/patient-zero/routes';
import { continentHoldings, countryName, heldCountries, worldShare } from '~/lib/patient-zero/territory';
import { loadWorld } from '~/lib/patient-zero/world';
import { bakedWorld, filling, gameOn, placeOf, placesIn, tableOf, WORLD } from './helpers/patient-zero';

const VIEW = { lng: 0, lat: 0, radius: 100, middle: [200, 150] as [number, number] };

describe('the globe', () => {
  it('measures between points, and knows east and north even at the pole', () => {
    expect(distanceKm(toVector(0, 0), toVector(90, 0))).toBeCloseTo(10_007.5, 0);
    expect(eastNorth(toVector(0, 0)).north[2]).toBeCloseTo(1);
    expect(eastNorth([0, 0, 1]).east).toEqual([0, 1, 0]);
    expect(toLngLat(between(toVector(0, 0), toVector(40, 0), 0.5))[0]).toBeCloseTo(20);
    const point = toVector(5, 5);
    expect(between(point, point, 0.5)).toBe(point);
  });

  it('keeps the numbering that saved games, links and baked data rely on', () => {
    expect(grid()).toHaveLength(5762);
    expect(cellAt(toVector(-1.6, 55.6)).index).toBe(247);
    expect(cellAt(toVector(175.5, -38)).index).toBe(2363);
    const hexagon = grid().find((cell) => cell.neighbours.length === 6 && Math.abs(cell.lat) < 5)!;
    expect(cellsWithin(hexagon.index, 2).size).toBe(19);
  });

  it('puts what it faces in the middle, and finds the point under a pointer', () => {
    expect(projector(VIEW)(toVector(0, 0))).toMatchObject({ left: 200, top: 150, depth: 1 });
    expect(toLngLat(pointUnder(VIEW, 200, 150)!)).toEqual([expect.closeTo(0), expect.closeTo(0)]);
    expect(pointUnder(VIEW, 0, 0)).toBeNull();
    expect(headingOnCanvas(projector(VIEW), toVector(0, 0), toVector(10, 0))).toBeCloseTo(Math.PI / 2);
  });

  it('turns with a drag but never upside down, and the short way round', () => {
    expect(dragged(VIEW, 10, 0).lng).toBeLessThan(0);
    expect(dragged(VIEW, 0, 1000).lat).toBe(85);
    expect(Math.abs(turnedTowards({ ...VIEW, lng: 170 }, { lng: -170, lat: 20 }, 0.5).lng)).toBeCloseTo(180);
  });
});

describe('chance', () => {
  it('repeats for the same parts and spreads evenly', () => {
    expect(chance(1, 'ship')).toBe(chance(1, 'ship'));
    const rolls = Array.from({ length: 2000 }, (_item, index) => chance('spread', index));
    expect(rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length).toBeCloseTo(0.5, 1);
    expect(shuffled([1, 2, 3, 4], 'cards').toSorted()).toEqual([1, 2, 3, 4]);
  });

  it('picks by weight, and nothing when nothing weighs', () => {
    const items = [{ weight: 0 }, { weight: 3 }, { weight: 1 }];
    expect(weighted(items, 0)).toBe(items[1]);
    expect(weighted(items, 0.9)).toBe(items[2]);
    expect(weighted([items[0]!], 0.5)).toBeUndefined();
  });
});

describe('the baked world', () => {
  it('has climates, countries, names, a coast and records in every place', () => {
    const london = WORLD.places[placeOf('london')]!;
    expect(london).toMatchObject({ country: 'GB', continent: 'EUROPE' });
    expect(london.rain).toBeGreaterThan(500);
    expect(london.warmest).toBeGreaterThan(london.coldest);
    expect(WORLD.places.every(({ name, country }) => name && country.length === 2)).toBe(true);
    expect(WORLD.coast.length).toBeGreaterThan(50);
    expect(WORLD.land).toHaveLength(grid().length);
  });

  it('puts every port on a place of its own that ships can reach', () => {
    const places = WORLD.ports.map(({ place }) => place);
    expect(places.every((place) => WORLD.places[place])).toBe(true);
    expect(new Set(places).size).toBe(places.length);
    const start = WORLD.places[places[0]!]!.cell;
    for (const place of places) expect(seaRoute(WORLD, start, WORLD.places[place]!.cell).at(0)).toBe(start);
  });

  it.each(INVADERS.map(({ id }) => id))('lets the %s live where it starts and where it was recorded', (id) => {
    const table = tableOf(id);
    for (const port of table.invader.starts) expect(isHome(table, placeOf(port))).toBe(true);
    WORLD.records[id].forEach((turn, index) => turn >= 0 && expect(isHome(table, index)).toBe(true));
    expect(worldShare(gameOn(table), table)).toBeGreaterThan(0);
  });
});

describe('where an invader can live', () => {
  it('keeps toads out of the cold and lets them a little further once hardy', () => {
    const toad = invaderOf('toad');
    const place = { ...WORLD.places[placeOf('london')]!, warmest: 28, rain: 3000, coldest: toad.needs.coldest };
    expect(climateFit(toad, place, [])).toBe(0);
    expect(climateFit(toad, place, ['hardy'])).toBeGreaterThan(0.5);
  });

  it('counts poor land for more once anything will do', () => {
    const table = tableOf('toad');
    const poor = fits(table).findIndex((fit) => fit > 0 && fit < 0.5);
    expect(fits(table, ['anywhere'])[poor]).toBeGreaterThan(fits(table)[poor]!);
    expect(fits(table)).toBe(fits(table));
  });
});

describe('the ways by sea', () => {
  const cellOf = (port: string) => WORLD.places[placeOf(port)]!.cell;

  it('goes round the land', () => {
    const km = routeKm(seaRoute(WORLD, cellOf('london'), cellOf('mumbai')));
    expect(km).toBeGreaterThan(11_000);
    expect(km).toBeLessThan(15_000);
  });

  it('squeezes along the coast when that is the only way', () => {
    const coastal = { ...WORLD, land: new Uint8Array(grid().length).fill(8) };
    const route = seaRoute(coastal, cellOf('london'), cellOf('rotterdam'));
    expect([route.at(0), route.at(-1)]).toEqual([cellOf('london'), cellOf('rotterdam')]);
  });

  it('says so when there is no way', () => {
    const inland = grid().find(
      (cell) =>
        WORLD.land[cell.index] === 9 && !WORLD.ports.some(({ place }) => WORLD.places[place]!.cell === cell.index),
    )!;
    expect(() => seaRoute(WORLD, cellOf('london'), inland.index)).toThrow('No way by sea');
  });
});

describe('who holds what', () => {
  it('names countries as a sentence does', () => {
    expect(['GB', 'FR', 'CD', 'KY'].map(countryName)).toEqual([
      ...['the United Kingdom', 'France', 'DR Congo', 'the Cayman Islands'],
    ]);
  });

  it('counts countries and continents, leaving out continents it could never live in', () => {
    const table = tableOf();
    const game = gameOn(table, { population: filling(placesIn('AU')) });
    expect([...heldCountries(game, WORLD)]).toEqual(['AU']);
    const oceania = continentHoldings(game, table).find(({ id }) => id === 'OCEANIA')!;
    expect(oceania).toMatchObject({ name: 'Oceania' });
    expect(oceania.holding.share).toBeGreaterThan(0.5);
    const european = {
      ...table,
      world: { ...WORLD, places: WORLD.places.map((place) => ({ ...place, continent: 'EUROPE' as const })) },
    };
    expect(continentHoldings(game, european).map(({ id }) => id)).toEqual(['EUROPE']);
  });

  it('holds nothing of a world it cannot live in', () => {
    const frozen = {
      ...WORLD,
      places: WORLD.places.map((place) => ({ ...place, warmest: -30 })),
      records: { ...WORLD.records, rat: WORLD.records.rat.map(() => -1) },
    };
    expect(worldShare(gameOn(tableOf()), { ...tableOf(), world: frozen })).toBe(0);
  });
});

describe('loading', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tries again after a failure, then keeps what it loaded', async () => {
    const fetching = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, json: () => Promise.resolve(bakedWorld()) });
    vi.stubGlobal('fetch', fetching);
    await expect(loadWorld()).rejects.toThrow('503');
    expect((await loadWorld()).places.length).toBe(WORLD.places.length);
    await loadWorld();
    expect(fetching).toHaveBeenCalledTimes(2);
  });
});
