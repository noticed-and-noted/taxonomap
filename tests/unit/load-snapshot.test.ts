/** Baked snapshots: a missing one resolves null, so callers can ask GBIF live instead. */
import { loadSnapshot } from '~/lib/data/load';

afterEach(() => vi.unstubAllGlobals());

describe('loadSnapshot', () => {
  it('resolves null when the snapshot is missing, asking only once', async () => {
    const fetchSnapshot = vi.fn(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchSnapshot);
    await expect(loadSnapshot('years')).resolves.toBeNull();
    await expect(loadSnapshot('years')).resolves.toBeNull();
    expect(fetchSnapshot).toHaveBeenCalledOnce();
  });
});
