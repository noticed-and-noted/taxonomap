/** The Stats tab's species lists: named from the index, then given photos and the names the photo lookup found. */
import { photosForKeys, resolveNames, topSpecies } from '~/lib/species/groups';
import { speciesRows } from '~/lib/stats/speciesRows';

vi.mock('~/lib/species/groups', () => ({ topSpecies: vi.fn(), photosForKeys: vi.fn(), resolveNames: vi.fn() }));

const image = { url: 'https://example.test/toad.jpg' } as never;

describe('speciesRows', () => {
  it('adds photos, common names, and names for species the index lacked', async () => {
    vi.mocked(resolveNames).mockResolvedValue(new Map([[4, 'Bombus hortorum']]));
    vi.mocked(topSpecies).mockResolvedValue([
      { key: 1, scientificName: 'Bufo bufo', commonName: 'Common Toad', records: 4 },
      { key: 2, scientificName: 'Species 2', records: 3, unnamed: true },
      { key: 3, scientificName: 'Species 3', records: 2, unnamed: true },
      { key: 4, scientificName: 'Species 4', records: 1, unnamed: true },
    ]);
    vi.mocked(photosForKeys).mockResolvedValue({
      images: new Map([[1, image]]),
      names: new Map([[2, 'Anguis fragilis']]),
      commonNames: new Map([
        [1, 'Toad'],
        [2, 'Slow-worm'],
      ]),
      counts: new Map(),
    });
    const rows = await speciesRows([
      { key: 1, records: 4 },
      { key: 2, records: 3 },
      { key: 3, records: 2 },
      { key: 4, records: 1 },
    ]);
    expect(rows).toEqual([
      { key: 1, scientificName: 'Bufo bufo', commonName: 'Common Toad', records: 4, image },
      { key: 2, scientificName: 'Anguis fragilis', commonName: 'Slow-worm', records: 3 },
      { key: 3, scientificName: 'Species 3', records: 2, unnamed: true },
      { key: 4, scientificName: 'Bombus hortorum', records: 1 },
    ]);
    expect(resolveNames).toHaveBeenCalledWith([3, 4], undefined);
    expect(topSpecies).toHaveBeenCalledWith(
      {},
      {
        known: [
          { name: '1', count: 4 },
          { name: '2', count: 3 },
          { name: '3', count: 2 },
          { name: '4', count: 1 },
        ],
      },
    );
  });

  it('looks nothing up for no species, and passes a signal on', async () => {
    expect(await speciesRows([])).toEqual([]);
    const signal = new AbortController().signal;
    vi.mocked(topSpecies).mockResolvedValue([]);
    vi.mocked(photosForKeys).mockResolvedValue({
      images: new Map(),
      names: new Map(),
      commonNames: new Map(),
      counts: new Map(),
    });
    await speciesRows([{ key: 1, records: 1 }], signal);
    expect(topSpecies).toHaveBeenLastCalledWith({}, expect.objectContaining({ signal }));
  });
});
