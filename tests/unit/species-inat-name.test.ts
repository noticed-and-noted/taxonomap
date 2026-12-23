/** A browser-rendered species page takes iNaturalist's name, or none when it has none. */
const inatNames = vi.hoisted(() =>
  vi.fn<(taxa: { key: number; rank: string }[]) => Promise<Map<number, string | null>>>(),
);
vi.mock('~/lib/photos/taxon-photos', () => ({ inatNames }));

const blackbird = { key: 7, rank: 'SUBSPECIES' as const };

afterEach(() => inatNames.mockReset());

describe('inatNameOf', () => {
  it('names the taxon as iNaturalist does, at its own rank', async () => {
    inatNames.mockResolvedValue(new Map([[7, 'Azores Blackbird']]));
    const { inatNameOf } = await import('~/lib/species/inat-name');
    expect(await inatNameOf(blackbird)).toBe('Azores Blackbird');
    expect(inatNames).toHaveBeenCalledWith([blackbird]);
  });

  it('is null when iNaturalist has no name or fails', async () => {
    const { inatNameOf } = await import('~/lib/species/inat-name');
    inatNames.mockResolvedValue(new Map([[7, null]]));
    expect(await inatNameOf(blackbird)).toBeNull();
    inatNames.mockRejectedValue(new Error('down'));
    expect(await inatNameOf(blackbird)).toBeNull();
  });
});
