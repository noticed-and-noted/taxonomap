/** The list of mapped groups, and how a link names one. */
import { groupOf, groupRef } from '~/lib/richness/catalogue';
import { GROUPS, INDEX } from './helpers/group-maps';

const FILES: Record<string, unknown> = {
  '/richness/index.json': INDEX,
  '/richness/v1/groups.json': GROUPS,
  '/data/tree.json': { nodes: [] },
};

afterEach(() => vi.unstubAllGlobals());

describe('loadCatalogue', () => {
  it('loads once, and tries again after a failure', async () => {
    vi.resetModules();
    const { loadCatalogue } = await import('~/lib/richness/catalogue');
    const fetcher = vi.fn(async (_path: string) => new Response('', { status: 500 }));
    vi.stubGlobal('fetch', fetcher);
    await expect(loadCatalogue()).rejects.toThrow('answered 500');

    fetcher.mockImplementation(async (path) => new Response(JSON.stringify(FILES[path])));
    const { table, names } = await loadCatalogue();
    expect(table).toEqual(GROUPS);
    expect(names.get('Aves')).toBe('Birds');
    fetcher.mockClear();
    await loadCatalogue();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('a link’s group', () => {
  it('is its name, rank and the group around it, and none for all life', () => {
    expect(groupRef(GROUPS, 3)).toBe('Aves.class.Animalia');
    expect(groupRef(GROUPS, 0)).toBeNull();
  });

  it('finds its place again, or all life for one the maps don’t hold', () => {
    expect(GROUPS.names.map((_name, group) => groupOf(GROUPS, groupRef(GROUPS, group)))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(groupOf(GROUPS, 'Aves.order.Animalia')).toBe(0);
    expect(groupOf(GROUPS, 'Dodo.genus.Aves')).toBe(0);
  });
});
