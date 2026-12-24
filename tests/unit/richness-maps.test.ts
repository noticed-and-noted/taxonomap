/** Finding and reading the baked richness maps. */
import { fileOf, loadGroups, readHexes } from '~/lib/richness/groupMaps';
import { GROUPS, INDEX, packFile } from './helpers/group-maps';

const HEX = { place: 5, richness: 40, found: 30, records: 60, coverage: 181, firmness: 3 };

function serve(files: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (path: string) => {
    const body = files[path];
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  });
}

afterEach(() => vi.unstubAllGlobals());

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

describe('fileOf', () => {
  it('names the last file that starts at or before the group', () => {
    expect(fileOf(INDEX, 2, 0, 2)).toBe('/richness/v1/2/0-0.bin');
    expect(fileOf(INDEX, 2, 0, 5)).toBe('/richness/v1/2/0-1.bin');
  });

  it('is undefined where the tile has no such group', () => {
    expect(fileOf(INDEX, 5, 12, 2)).toBeUndefined();
    expect(fileOf(INDEX, 5, 99, 2)).toBeUndefined();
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
    expect([...hexes.firmness]).toEqual([3, 0]);
  });

  it('is undefined for a group the file lacks', async () => {
    expect(await readHexes(file, 4)).toBeUndefined();
  });
});
