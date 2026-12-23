/** Finding and reading the baked richness maps. */
import { cellToChildren, getRes0Cells, latLngToCell } from 'h3-js';
import { fileOf, loadGroups, readHexes, tilesIn, tileStart } from '~/lib/richness/groupMaps';
import { cellAt } from '~/lib/richness/hexPlaces';
import { GROUPS, INDEX, packFile } from './helpers/group-maps';

const HEX = { place: 5, richness: 40, found: 30, records: 60, coverage: 181, firmness: 3 };

function serve(files: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (path: string) => {
    const body = files[path];
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('cellAt', () => {
  it('counts through every cell in H3’s order', () => {
    const cells = getRes0Cells()
      .sort()
      .flatMap((base) => cellToChildren(base, 2));
    const places = cells.map((cell) => Number((BigInt(`0x${cell}`) >> 45n) & 127n) * 49);
    const digits = cells.map((cell) => Number((BigInt(`0x${cell}`) >> 39n) & 63n));
    const expected = places.map((place, index) => place + (digits[index]! >> 3) * 7 + (digits[index]! & 7));
    expect(expected.map((place) => cellAt(place, 2))).toEqual(cells);
  });
});

describe('loadGroups', () => {
  it('loads the files and the groups', async () => {
    serve({ '/richness/index.json': INDEX, '/richness/v1/groups.json': GROUPS });
    expect(await loadGroups()).toEqual({ index: INDEX, table: GROUPS });
  });

  it('refuses a missing file, and a format it can’t read', async () => {
    serve({});
    await expect(loadGroups()).rejects.toThrow('answered 404');
    serve({ '/richness/index.json': { ...INDEX, format: 1 } });
    await expect(loadGroups()).rejects.toThrow('format 1');
  });
});

describe('tilesIn', () => {
  const around = { west: -1, south: 51, east: 1, north: 52 };

  it('is the whole world for large hexes', () => {
    expect(tilesIn(around, 3)).toEqual([0]);
  });

  it('is the base cells in view for small ones', () => {
    const london = Number((BigInt(`0x${latLngToCell(51.5, 0, 0)}`) >> 45n) & 127n);
    expect(tilesIn(around, 5)).toEqual([london]);
    expect(tilesIn({ west: -20, south: 30, east: 40, north: 70 }, 4).length).toBeGreaterThan(4);
  });

  it('crosses the antimeridian the short way', () => {
    const wrapped = tilesIn({ west: 175, south: -20, east: -175, north: -10 }, 4);
    expect(wrapped.length).toBeLessThan(5);
  });
});

it('starts a tile after the ones before it', () => {
  expect(tileStart(3, 4)).toBe(3 * 2401);
});

describe('fileOf', () => {
  it('names the last file that starts at or before the group', () => {
    expect(fileOf(INDEX, 2, 0, 2)).toBe('/richness/v1/2/0-0.bin');
    expect(fileOf(INDEX, 2, 0, 5)).toBe('/richness/v1/2/0-1.bin');
  });

  it('is undefined where the tile has no such group', () => {
    expect(fileOf(INDEX, 4, 12, 2)).toBeUndefined();
    expect(fileOf(INDEX, 4, 99, 2)).toBeUndefined();
  });
});

describe('readHexes', () => {
  const file = Uint8Array.from(
    packFile({ 3: [HEX], 5: [HEX, { ...HEX, place: 9, richness: 0, coverage: 0, firmness: 0 }] }),
  ).buffer;

  it('unpacks a group’s hexes', async () => {
    const hexes = (await readHexes(file, 5))!;
    expect([...hexes.places]).toEqual([5, 9]);
    expect([...hexes.richness]).toEqual([40, 0]);
    expect([...hexes.found]).toEqual([30, 30]);
    expect(hexes.records[0]).toBeCloseTo(Math.exp(60 / 13), 2);
    expect(hexes.coverage[0]).toBeCloseTo(0.9);
    expect(hexes.coverage[1]).toBe(-1);
    expect([...hexes.firmness]).toEqual([3, 0]);
  });

  it('is undefined for a group the file lacks', async () => {
    expect(await readHexes(file, 4)).toBeUndefined();
  });
});
