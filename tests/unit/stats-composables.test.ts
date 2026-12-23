// @vitest-environment jsdom
/** The Stats tab's composables: loading on sight, one place's answers replacing another's, and the rated hexagon. */
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { TooManySpeciesError } from '~/lib/stats/speciesLists';
import { $ratedRing } from '~/stores/map-messages';

const mocks = vi.hoisted(() => ({ yearsRecorded: vi.fn(), recordingAround: vi.fn() }));
vi.mock('~/lib/stats/speciesLists', async (original) => ({
  ...(await original<typeof import('~/lib/stats/speciesLists')>()),
  yearsRecorded: mocks.yearsRecorded,
}));
vi.mock('~/lib/richness/recording', () => ({ recordingAround: mocks.recordingAround }));

const { useSeen } = await import('~/composables/useSeen');
const { useStat } = await import('~/composables/useStat');
const { useRowYears } = await import('~/composables/useRowYears');
const { useRecording } = await import('~/composables/useRecording');

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The page's observers, for a test to say what comes into view. */
let observers: { isWatching: boolean; report: (isIntersecting: boolean) => void }[] = [];

beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private readonly state;
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.state = { isWatching: false, report: (isIntersecting: boolean) => callback([{ isIntersecting }]) };
        observers.push(this.state);
      }
      observe() {
        this.state.isWatching = true;
      }
      disconnect() {
        this.state.isWatching = false;
      }
    },
  );
  mocks.yearsRecorded.mockReset();
  mocks.recordingAround.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('useSeen', () => {
  it('notes the first time an element nears the screen, and stops watching', async () => {
    const scope = effectScope();
    const element = shallowRef<Element>();
    const isSeen = scope.run(() => useSeen(element))!;
    element.value = document.createElement('div');
    await nextTick();
    observers[0]!.report(false);
    expect(isSeen.value).toBe(false);
    observers[0]!.report(true);
    expect(isSeen.value).toBe(true);
    expect(observers[0]!.isWatching).toBe(false);
    element.value = document.createElement('p');
    await nextTick();
    expect(observers).toHaveLength(1);
    scope.stop();
  });
});

describe('useStat', () => {
  /** A stat in view, for a place a test can change. */
  async function setup(load: (signal: AbortSignal) => Promise<string>) {
    const scope = effectScope();
    const place = ref('one');
    const section = shallowRef<Element>(document.createElement('div'));
    const stat = scope.run(() => useStat({ section, inputs: () => place.value, load }))!;
    await nextTick();
    return { stat, place, stop: () => scope.stop() };
  }

  it('loads once seen, and again for another place', async () => {
    const load = vi.fn(async () => 'answer');
    const { stat, place, stop } = await setup(load);
    expect(load).not.toHaveBeenCalled();
    observers[0]!.report(true);
    await settle();
    expect(stat.value.value).toBe('answer');
    place.value = 'two';
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    stop();
  });

  it('tells a place too large from a failure', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new TooManySpeciesError());
    const { stat, stop } = await setup(load);
    observers[0]!.report(true);
    await settle();
    expect([stat.isTooLarge.value, stat.error.value]).toEqual([true, null]);
    load.mockRejectedValueOnce(new Error('broken'));
    await stat.reload();
    expect([stat.isTooLarge.value, stat.error.value]).toEqual([false, 'unknown']);
    stop();
  });

  it('drops answers for a place no longer shown', async () => {
    const answers: { resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
    const { stat, place, stop } = await setup(
      () => new Promise((resolve, reject) => answers.push({ resolve, reject })),
    );
    observers[0]!.report(true);
    await nextTick();
    place.value = 'two';
    await nextTick();
    place.value = 'three';
    await nextTick();
    answers[0]!.resolve('stale');
    answers[1]!.reject(new TooManySpeciesError());
    await settle();
    expect([stat.value.value, stat.isTooLarge.value]).toEqual([undefined, false]);
    stop();
  });
});

describe('useRowYears', () => {
  it('looks the species newly shown up together, once, and afresh for another place', async () => {
    const answers: ((value: unknown) => void)[] = [];
    mocks.yearsRecorded.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const scope = effectScope();
    const place = shallowRef<OccurrenceFilter>({ geometry: 'one' });
    const keys = ref([1, 2]);
    const years = scope.run(() =>
      useRowYears(
        () => place.value,
        () => keys.value,
      ),
    )!;
    answers[0]!(new Map([[1, { first: 1990, last: 2010 }]]));
    await settle();
    expect(years.value.get(1)).toEqual({ first: 1990, last: 2010 });
    expect(years.value.get(2)).toBeNull();
    keys.value = [1, 2, 3, 4];
    await nextTick();
    const askedFor = () => mocks.yearsRecorded.mock.calls.map(([, asked]) => asked as number[]);
    expect(askedFor()).toEqual([
      [1, 2],
      [3, 4],
    ]);
    keys.value = [2, 3];
    await nextTick();
    expect(askedFor()).toHaveLength(2);
    keys.value = [1, 2, 3, 4];
    place.value = { geometry: 'two' };
    await nextTick();
    answers[1]!(new Map([[3, { first: 1, last: 2 }]]));
    await settle();
    expect(years.value.size).toBe(0);
    expect(askedFor().slice(2)).toEqual([[1, 2, 3, 4]]);
    scope.stop();
  });

  it('gives null for one that can’t be looked up', async () => {
    mocks.yearsRecorded.mockRejectedValue(new Error('broken'));
    const scope = effectScope();
    const years = scope.run(() =>
      useRowYears(
        () => ({}),
        () => [7],
      ),
    )!;
    await settle();
    expect(years.value.get(7)).toBeNull();
    scope.stop();
  });
});

describe('useRecording', () => {
  const RING: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
  ];
  const CELL = { ring: RING, wkt: 'one', level: 5, tileTotal: 1 };
  const found = { hex: { ring: RING, level: 5 }, overall: {}, groups: [] };

  it('dashes the hexagon rated on the map for a finer cell, until it is done with', async () => {
    mocks.recordingAround.mockResolvedValue(found);
    const scope = effectScope();
    const { recording } = scope.run(() =>
      useRecording(
        () => ({ ...CELL, level: 8 }),
        () => [212],
      ),
    )!;
    await vi.waitFor(() => expect(recording.value).toBe(found));
    expect(mocks.recordingAround.mock.calls[0]!.slice(1, 3)).toEqual([8, 212]);
    expect($ratedRing.get()).toBe(RING);
    scope.stop();
    expect($ratedRing.get()).toBeNull();
  });

  it('dashes nothing when the cell itself is rated', async () => {
    mocks.recordingAround.mockResolvedValue(found);
    const scope = effectScope();
    const { recording } = scope.run(() =>
      useRecording(
        () => CELL,
        () => [],
      ),
    )!;
    await vi.waitFor(() => expect(recording.value).toBe(found));
    expect($ratedRing.get()).toBeNull();
    scope.stop();
  });

  it('has none without a cell, for several taxa, or where the maps give none', async () => {
    mocks.recordingAround.mockResolvedValue(null);
    const scope = effectScope();
    const cell = shallowRef<typeof CELL | null>(null);
    const taxa = ref<number[]>([]);
    const { recording } = scope.run(() =>
      useRecording(
        () => cell.value,
        () => taxa.value,
      ),
    )!;
    expect(recording.value).toBeNull();
    [cell.value, taxa.value] = [CELL, [1, 2]];
    await nextTick();
    expect(recording.value).toBeNull();
    expect(mocks.recordingAround).not.toHaveBeenCalled();
    taxa.value = [];
    await nextTick();
    expect(recording.value).toBeUndefined();
    await vi.waitFor(() => expect(recording.value).toBeNull());
    expect($ratedRing.get()).toBeNull();
    scope.stop();
  });

  it('drops a cell’s rating once another is picked', async () => {
    const answers: ((value: unknown) => void)[] = [];
    mocks.recordingAround.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const scope = effectScope();
    const cell = shallowRef(CELL);
    const { recording } = scope.run(() =>
      useRecording(
        () => cell.value,
        () => [],
      ),
    )!;
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    cell.value = { ...CELL, wkt: 'two' };
    await nextTick();
    answers[0]!(found);
    await settle();
    expect(recording.value).toBeUndefined();
    scope.stop();
  });
});
