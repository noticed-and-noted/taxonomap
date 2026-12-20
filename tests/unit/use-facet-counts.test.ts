// @vitest-environment jsdom
/** The filter flyouts' option counts, run in a Vue effect scope against a fake GBIF. */
import { effectScope, nextTick, ref } from 'vue';
import type { FacetField } from '~/lib/gbif';
import { facets, stubNetwork } from './helpers/network';

afterEach(() => vi.unstubAllGlobals());

async function settle() {
  for (let tick = 0; tick < 5; tick++) await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('useFacetCounts', () => {
  it('counts each option with multiselect facets, and loads nothing while no field is wanted', async () => {
    vi.resetModules();
    const calls = stubNetwork(() => facets(30, 'CONTINENT', [['EUROPE', 20]]));
    const { useFacetCounts } = await import('~/composables/useFacetCounts');
    const fields = ref<FacetField[]>([]);
    const scope = effectScope();
    const counts = scope.run(() => useFacetCounts(() => fields.value))!;

    await settle();
    expect(calls).toHaveLength(0);
    expect(counts.value).toEqual({});

    fields.value = ['continent', 'basisOfRecord'];
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.searchParams.get('facetMultiselect')).toBe('true');
    expect(calls[0]!.searchParams.getAll('facet').sort()).toEqual(['basisOfRecord', 'continent']);
    expect(counts.value).toEqual({ continent: { EUROPE: 20 }, basisOfRecord: {} });

    fields.value = [];
    await settle();
    expect(counts.value).toEqual({});
    scope.stop();
  });

  it('drops the answer to a request a newer one replaced', async () => {
    vi.resetModules();
    let release: () => void = () => {};
    const stalled = new Promise<void>((resolve) => (release = resolve));
    stubNetwork(async () => {
      await stalled;
      return facets(1, 'CONTINENT', [['ASIA', 1]]);
    });
    const { useFacetCounts } = await import('~/composables/useFacetCounts');
    const fields = ref<FacetField[]>(['continent']);
    const scope = effectScope();
    const counts = scope.run(() => useFacetCounts(() => fields.value))!;
    await settle();

    fields.value = [];
    release();
    await settle();
    expect(counts.value).toEqual({});
    scope.stop();
  });
});
