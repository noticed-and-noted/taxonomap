// @vitest-environment jsdom
/** The Richness tab's composables: the group mapped, and the picked hexagon's rating. */
import { effectScope, nextTick, ref } from 'vue';
import { $richnessGroup, $richnessHex, retryRichness } from '~/stores/richness';
import { GROUPS, INDEX } from './helpers/group-maps';

const mocks = vi.hoisted(() => ({ loadCatalogue: vi.fn(), recordingIn: vi.fn() }));
vi.mock('~/lib/richness/catalogue', async (original) => ({
  ...(await original<typeof import('~/lib/richness/catalogue')>()),
  loadCatalogue: mocks.loadCatalogue,
}));
vi.mock('~/lib/richness/recording', () => ({ recordingIn: mocks.recordingIn }));

const { useRichnessGroup } = await import('~/composables/useRichnessGroup');
const { useRichnessHex } = await import('~/composables/useRichnessHex');

const CATALOGUE = { index: INDEX, table: GROUPS, names: new Map([['Aves', 'Birds']]) };
const BIRDS = { group: 3, title: 'Birds', detail: 'Aves, class', species: 60 };

const scope = effectScope();
afterAll(() => scope.stop());
beforeEach(() => {
  mocks.loadCatalogue.mockReset().mockResolvedValue(CATALOGUE);
  mocks.recordingIn.mockReset();
  $richnessGroup.set(null);
  $richnessHex.set(null);
});

describe('useRichnessGroup', () => {
  it('loads once the tab shows, then names whichever group is mapped', async () => {
    const isActive = ref(false);
    const { group } = scope.run(() => useRichnessGroup(() => isActive.value))!;
    expect(mocks.loadCatalogue).not.toHaveBeenCalled();
    expect(group.value).toBeUndefined();
    isActive.value = true;
    await vi.waitFor(() => expect(group.value?.group).toBe(0));
    $richnessGroup.set('Aves.class.Animalia');
    expect(group.value).toEqual(BIRDS);
    isActive.value = false;
    await nextTick();
    isActive.value = true;
    await nextTick();
    expect(mocks.loadCatalogue).toHaveBeenCalledOnce();
  });

  it('says it failed, and tries again when asked', async () => {
    mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
    const { group, error } = scope.run(() => useRichnessGroup(() => true))!;
    await vi.waitFor(() => expect(error.value).not.toBeNull());
    retryRichness();
    await vi.waitFor(() => expect(group.value).toBeDefined());
    expect(error.value).toBeNull();
  });
});

describe('useRichnessHex', () => {
  it('rates the picked hexagon for the group, once both are known', async () => {
    const group = ref<typeof BIRDS>();
    const { recording } = scope.run(() => useRichnessHex(() => group.value))!;
    $richnessHex.set([-0.12, 51.5, 4]);
    await nextTick();
    expect(mocks.recordingIn).not.toHaveBeenCalled();
    mocks.recordingIn.mockResolvedValue('rated');
    group.value = BIRDS;
    await vi.waitFor(() => expect(recording.value).toBe('rated'));
    expect(mocks.recordingIn).toHaveBeenCalledWith([-0.12, 51.5], 4, BIRDS, expect.any(AbortSignal));
  });

  it('keeps only the newest hexagon’s answer', async () => {
    const answers: ((rating: string) => void)[] = [];
    mocks.recordingIn.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const { recording } = scope.run(() => useRichnessHex(() => BIRDS))!;
    $richnessHex.set([1, 51, 4]);
    await vi.waitFor(() => expect(answers.length).toBeGreaterThan(0));
    const first = [...answers];
    $richnessHex.set([2, 51, 4]);
    await vi.waitFor(() => expect(answers.length).toBeGreaterThan(first.length));
    first.forEach((answer) => answer('old'));
    await nextTick();
    expect(recording.value).toBeUndefined();
    answers.forEach((answer) => answer('new'));
    await vi.waitFor(() => expect(recording.value).toBe('new'));
  });
});
