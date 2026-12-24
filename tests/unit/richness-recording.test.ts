/** How well recorded a place is, from packed maps. */
import type { NameUsage } from '~/lib/gbif';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { hexAt, tileOf, tileSize } from '~/lib/richness/hexGrid';
import { findGroup, recordingAround, recordingIn } from '~/lib/richness/recording';
import { recordingStep } from '~/lib/richness/steps';
import { GROUPS, INDEX, packFile, type PackedHex } from './helpers/group-maps';

const LONDON = [-0.12, 51.5] as const;
const LEVEL = 5;
const HEX = hexAt([...LONDON], LEVEL)!;
const TILE = tileOf(HEX);
const PLACE = HEX.place % tileSize(LEVEL);
const { signal } = new AbortController();

const hexOf = (found: number, richness: number, firmness: number): PackedHex => ({
  place: PLACE,
  richness,
  found,
  records: 60,
  coverage: 181,
  firmness,
});
const MAIN = packFile({ 0: [hexOf(70, 100, 3)], 3: [hexOf(45, 50, 3)] });
const index = { ...INDEX, files: { ...INDEX.files, 5: { [TILE]: [0] } } };

/** Answers for the maps' files, and GBIF's for a taxon. */
function serve(files: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (input: string) => {
    const path = new URL(input, 'http://site.test').pathname;
    const body = files[path];
    if (body instanceof Buffer) return new Response(Uint8Array.from(body));
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  });
}

const usage = (fields: Partial<NameUsage>) =>
  ({ key: 1, scientificName: '', kingdom: 'Animalia', ...fields }) as NameUsage;

afterEach(() => vi.unstubAllGlobals());

describe('recordingStep', () => {
  it('goes by the share of likely species found', () => {
    expect([90, 70, 50, 20].map((found) => recordingStep(found, 100, 3))).toEqual([4, 3, 2, 1]);
  });

  it('holds places with few records down, and says nothing without an estimate', () => {
    expect([2, 1].map((firmness) => recordingStep(90, 100, firmness))).toEqual([3, 2]);
    expect(recordingStep(4, 0, 0)).toBe(0);
  });
});

describe('recordingAround', () => {
  it('rates all life and each main group found, in the cell itself', async () => {
    serve({ '/richness/index.json': index, [`/richness/v1/5/${TILE}-main.bin`]: MAIN });
    const recording = (await recordingAround(LONDON, LEVEL, undefined, signal))!;
    expect(recording.overall).toMatchObject({ group: 0, title: 'All life', found: 70, step: 3 });
    expect(recording.groups).toMatchObject([{ group: 3, title: 'Birds', found: 45, step: 4 }]);
    expect(recording.overall.records).toBe(101);
    expect(recording.hex).toMatchObject({ level: 5, point: LONDON });
    expect(recording.hex.ring[0]).toEqual(recording.hex.ring.at(-1));
  });

  it('orders the groups by species, and keeps the outline on the cell’s copy of the world', async () => {
    const both = packFile({ 0: [hexOf(70, 100, 3)], 3: [hexOf(5, 50, 3)], 4: [hexOf(9, 50, 3)] });
    const withFungi = { ...index, main: { ...INDEX.main, Fungi: 4 } };
    serve({ '/richness/index.json': withFungi, [`/richness/v1/5/${TILE}-main.bin`]: both });
    const recording = (await recordingAround([LONDON[0] + 360, LONDON[1]], LEVEL, undefined, signal))!;
    expect(recording.groups.map(({ title }) => title)).toEqual(['Fungi', 'Birds']);
    expect(recording.hex.ring.every(([lng]) => lng > 300)).toBe(true);
  });

  it('has nothing found where the maps have no hexagon or no file', async () => {
    const elsewhere = packFile({ 0: [{ ...hexOf(70, 100, 3), place: PLACE + 1 }] });
    serve({ '/richness/index.json': index, [`/richness/v1/5/${TILE}-main.bin`]: elsewhere });
    const nothing = { overall: { title: 'All life', found: 0, step: 0 }, groups: [] };
    expect(await recordingAround(LONDON, LEVEL, undefined, signal)).toMatchObject(nothing);
    serve({ '/richness/index.json': INDEX });
    expect(await recordingAround(LONDON, LEVEL, undefined, signal)).toMatchObject(nothing);
  });

  it('rates a cell at its own level, a finer one by the finest hexagon mapped, and none coarser than any', async () => {
    serve({ '/richness/index.json': { ...INDEX, files: { 2: {}, 3: {}, 4: {}, 5: {}, 6: {} } } });
    const levelFor = async (cellLevel: number) =>
      (await recordingAround(LONDON, cellLevel, undefined, signal))?.hex.level;
    const levels: HexLevel[] = [2, 3, 4, 5, 6];
    expect(await Promise.all(levels.map(levelFor))).toEqual(levels);
    expect(await Promise.all([7, 14].map(levelFor))).toEqual([6, 6]);
    expect(await Promise.all([0, 1].map(levelFor))).toEqual([undefined, undefined]);
  });

  it('says when a file is missing', async () => {
    serve({ '/richness/index.json': index });
    await expect(recordingAround(LONDON, LEVEL, undefined, signal)).rejects.toThrow('answered 404');
  });
});

it('has no rating past the grid’s ends', async () => {
  expect(await recordingAround([0, 89], 5, undefined, signal)).toBeNull();
  await expect(recordingIn([0, 89], 5, { group: 0, title: 'All life' }, signal)).rejects.toThrow('no hexagon');
});

describe('recordingIn', () => {
  const maps = { '/richness/index.json': index, [`/richness/v1/5/${TILE}-main.bin`]: MAIN };

  it('rates a main group, with all life among the others', async () => {
    serve(maps);
    const recording = await recordingIn(LONDON, 5, { group: 3, title: 'Birds' }, signal);
    expect(recording.overall).toMatchObject({ group: 3, found: 45, step: 4 });
    expect(recording.groups.map(({ title }) => title)).toEqual(['All life']);
  });

  it('rates any other group from its own file', async () => {
    serve({ ...maps, [`/richness/v1/5/${TILE}-0.bin`]: packFile({ 5: [hexOf(3, 10, 3)] }) });
    const recording = await recordingIn(LONDON, 5, { group: 5, title: 'Tits' }, signal);
    expect(recording.overall).toMatchObject({ title: 'Tits', found: 3, step: 1 });
    expect(recording.groups.map(({ title }) => title)).toEqual(['All life', 'Birds']);
  });
});

describe('recordingAround one group', () => {
  const TREE = { nodes: [{ n: 'Animalia', c: 'animals' }] };
  const maps = { '/richness/index.json': index, '/richness/v1/groups.json': GROUPS, '/data/tree.json': TREE };

  it('names a group in English, down to orders', async () => {
    serve({
      ...maps,
      [`/richness/v1/5/${TILE}-0.bin`]: packFile({ 3: [hexOf(45, 50, 3)], 5: [hexOf(3, 10, 3)] }),
      '/v1/species/901': usage({ rank: 'CLASS', canonicalName: 'Aves' }),
      '/v1/species/902': usage({ rank: 'FAMILY', canonicalName: 'Paridae', class: 'Aves' }),
      '/v1/species/906': usage({ rank: 'KINGDOM', canonicalName: 'Animalia' }),
    });
    expect(await recordingAround(LONDON, LEVEL, 901, signal)).toMatchObject({
      overall: { title: 'Birds', found: 45, step: 4 },
      groups: [],
    });
    expect(await recordingAround(LONDON, LEVEL, 902, signal)).toMatchObject({ overall: { title: 'Paridae' } });
    expect(await recordingAround(LONDON, LEVEL, 906, signal)).toMatchObject({ overall: { title: 'Animals' } });
  });

  it('has nothing found where the group has no file', async () => {
    serve({
      ...maps,
      '/richness/index.json': INDEX,
      '/v1/species/903': usage({ rank: 'CLASS', canonicalName: 'Aves' }),
    });
    expect(await recordingAround(LONDON, LEVEL, 903, signal)).toMatchObject({ overall: { found: 0, step: 0 } });
  });

  it('has no rating for a species, or a group without a map', async () => {
    serve({
      ...maps,
      '/v1/species/904': usage({ rank: 'SPECIES', canonicalName: 'Parus major' }),
      '/v1/species/905': usage({ rank: 'CLASS', canonicalName: 'Mammalia' }),
    });
    expect(await recordingAround(LONDON, LEVEL, 904, signal)).toBeNull();
    expect(await recordingAround(LONDON, LEVEL, 905, signal)).toBeNull();
  });
});

it('tells groups that share a name and rank apart by the groups around them', () => {
  const table = {
    ...GROUPS,
    names: ['Life', 'Animalia', 'Plantae', 'Aotus', 'Aotus'],
    rankOf: [0, 1, 1, 6, 6],
    parents: [-1, 0, 0, 2, 1],
  };
  expect(findGroup(table, usage({ rank: 'GENUS', canonicalName: 'Aotus' }))).toBe(4);
  expect(findGroup(table, usage({ rank: 'GENUS', canonicalName: 'Aotus', kingdom: 'Plantae' }))).toBe(3);
});
