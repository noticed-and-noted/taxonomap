// @vitest-environment jsdom
/** What the card and panel of a picked dot ask GBIF for: a quiet place's records, a busy one's summary, a dot's source. */
import { effectScope } from 'vue';
import type { Occurrence } from '~/lib/gbif';
import { useDotPlace } from '~/composables/useDotPlace';
import { useDotSource } from '~/composables/useDotSource';
import { $roundedSquare } from '~/stores/dots';
import { $selectedHex } from '~/stores/explorer';
import { $hexGeometry } from '~/stores/map-messages';
import { $dotsMode } from '~/stores/mode';

const gbif = vi.hoisted(() => ({
  searchOccurrences: vi.fn(),
  namedOccurrenceFacets: vi.fn(),
  occurrenceCount: vi.fn(),
}));
vi.mock('~/lib/gbif', async (original) => ({ ...(await original<object>()), ...gbif }));
vi.mock('~/lib/species/groups', () => ({ topSpecies: async () => [{ key: 9 }] }));

const PLACE = { ring: [], wkt: 'POLYGON((0 0,1 0,1 1,0 0))', tileTotal: 9 };
const record = (uncertainty: number) => ({ key: 1, coordinateUncertaintyInMeters: uncertainty }) as Occurrence;

function run<T>(callback: () => T) {
  const scope = effectScope();
  return { ...(scope.run(callback) as T), stop: () => scope.stop() };
}

function pick() {
  $selectedHex.set([-1.5, 52.5, 12]);
  $hexGeometry.set(PLACE);
}

/** GBIF's answer for a busy place, in these years. */
function answerBusy(years: string[], distinct?: { speciesKey: number }) {
  gbif.namedOccurrenceFacets.mockResolvedValue({
    count: 100,
    facets: { speciesKey: [], datasetKey: [{ name: 'a', count: 90 }], year: years.map((name) => ({ name, count: 1 })) },
    distinct,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  $dotsMode.set(true);
  pick();
});

describe('a place', () => {
  it('with few records is those records, from one request', async () => {
    gbif.searchOccurrences.mockResolvedValue({ count: 1, results: [record(10)] });
    const { place, isLoading, stop } = run(useDotPlace);
    expect(isLoading.value).toBe(true);
    await vi.waitFor(() => expect(isLoading.value).toBe(false));
    expect(place.value).toMatchObject({ count: 1, busy: null });
    expect(gbif.namedOccurrenceFacets).not.toHaveBeenCalled();
    $selectedHex.set(null);
    await vi.waitFor(() => expect(place.value).toBeNull());
    stop();
  });

  it('with many is summed up, and marks the square its records are rounded to', async () => {
    gbif.searchOccurrences.mockResolvedValue({ count: 100, results: [record(707), record(707)] });
    gbif.occurrenceCount.mockResolvedValue(95);
    answerBusy(['1987', '1999'], { speciesKey: 12 });
    const { place, stop } = run(useDotPlace);
    await vi.waitFor(() => expect(place.value).not.toBeNull());
    expect(place.value!.busy).toMatchObject({
      speciesTotal: 12,
      since: 1987,
      square: { sideM: 1000, records: 95 },
      species: [{ key: 9 }],
    });
    expect($roundedSquare.get()).toHaveLength(5);
    stop();
    expect($roundedSquare.get()).toBeNull();
  });

  it('marks no square when most records are exact, and does without years', async () => {
    gbif.searchOccurrences.mockResolvedValue({ count: 100, results: [record(707), record(707)] });
    gbif.occurrenceCount.mockResolvedValue(5);
    answerBusy([]);
    const first = run(useDotPlace);
    await vi.waitFor(() => expect(first.place.value).not.toBeNull());
    expect(first.place.value!.busy).toMatchObject({ square: null, since: null, speciesTotal: 0 });
    first.stop();
    gbif.searchOccurrences.mockResolvedValue({ count: 100, results: [record(10)] });
    const second = run(useDotPlace);
    await vi.waitFor(() => expect(second.place.value).not.toBeNull());
    expect(second.place.value!.busy!.square).toBeNull();
    second.stop();
  });

  it('drops an answer that comes after the panel has gone', async () => {
    let answer = (_found: unknown) => {};
    gbif.searchOccurrences.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { place, stop } = run(useDotPlace);
    stop();
    answer({ count: 0, results: [] });
    await Promise.resolve();
    expect(place.value).toBeNull();
  });
});

describe("a shared dot's source", () => {
  const answerWith = (count: number, label?: string) =>
    gbif.namedOccurrenceFacets.mockResolvedValue({ count: 100, facets: { datasetKey: [{ name: 'a', count, label }] } });

  it('is the one with the most records, and says whether they are most of them', async () => {
    for (const [count, hasMost] of [
      [80, true],
      [50, false],
    ] as const) {
      answerWith(count, 'Bird survey');
      const { source, stop } = run(useDotSource);
      await vi.waitFor(() => expect(source.value).toEqual({ key: 'a', title: 'Bird survey', hasMost }));
      stop();
    }
  });

  it('is left out when GBIF has no title for it', async () => {
    answerWith(80);
    const { source, isLoading, stop } = run(useDotSource);
    await vi.waitFor(() => expect(isLoading.value).toBe(false));
    expect(source.value).toBeNull();
    stop();
  });

  it('is not asked for before the dot has its square', () => {
    $hexGeometry.set(null);
    const { source, stop } = run(useDotSource);
    expect(source.value).toBeNull();
    expect(gbif.namedOccurrenceFacets).not.toHaveBeenCalled();
    stop();
  });
});
