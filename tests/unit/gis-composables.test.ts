// @vitest-environment jsdom
/** GIS mode's composables: settled loads, species lists and years, fixed rows, media queries, keys and the figures. */
import { effectScope, nextTick, ref, type EffectScope } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import type { SpeciesList } from '~/lib/gis/speciesLists';
import { hexAt } from '~/lib/richness/hexGrid';
import { $draft, $isReshaping, $drawn, addItems, clearSelection, pickHex, startDraft } from '~/stores/drawn';
import { $gisTab, $gisView, $isTableOpen, $listedGaps, $ratedGroup, $speciesList, $tableTab } from '~/stores/gis';

const mocks = vi.hoisted(() => ({
  speciesYearCounts: vi.fn(),
  loadSpeciesList: vi.fn(),
  loadTotals: vi.fn(),
  loadYearComparison: vi.fn(),
  loadCoverage: vi.fn(),
}));
vi.mock('~/lib/gbif', async (original) => ({
  ...(await original<typeof import('~/lib/gbif')>()),
  speciesYearCounts: mocks.speciesYearCounts,
}));
vi.mock('~/lib/gis/speciesLists', async (original) => ({
  ...(await original<typeof import('~/lib/gis/speciesLists')>()),
  loadSpeciesList: mocks.loadSpeciesList,
}));
vi.mock('~/lib/gis/figures', async (original) => ({
  ...(await original<typeof import('~/lib/gis/figures')>()),
  loadTotals: mocks.loadTotals,
  loadYearComparison: mocks.loadYearComparison,
}));
vi.mock('~/lib/gis/loadCoverage', () => ({
  loadCoverage: mocks.loadCoverage,
  mainGroups: async () => [null, 'Insecta.class.Arthropoda'],
}));

const { useFixedRows } = await import('~/composables/useFixedRows');
const { useGisFigures } = await import('~/composables/useGisFigures');
const { useGisKeys } = await import('~/composables/useGisKeys');
const { useMediaQuery } = await import('~/composables/useMediaQuery');
const { useSettledLoad } = await import('~/composables/useSettledLoad');
const { useSpeciesLists } = await import('~/composables/useSpeciesLists');
const { useSpeciesYears } = await import('~/composables/useSpeciesYears');

const PLACE: OccurrenceFilter = { taxonKey: 1 };
const OTHER_PLACE: OccurrenceFilter = { taxonKey: 2 };

let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  Object.values(mocks).forEach((mock) => mock.mockReset());
});
afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useSettledLoad', () => {
  it('loads once the input holds still, and again when it changes', async () => {
    vi.useFakeTimers();
    const wanted = ref<{ place: string } | null>({ place: 'a' });
    const load = vi.fn(async ({ place }: { place: string }) => `loaded ${place}`);
    const { value } = scope.run(() => useSettledLoad({ input: () => wanted.value, load, settle: () => 100 }))!;
    wanted.value = { place: 'b' };
    await vi.advanceTimersByTimeAsync(99);
    expect(load).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    expect(value.value).toBe('loaded b');
    wanted.value = { place: 'b' };
    await vi.advanceTimersByTimeAsync(200);
    expect(load).toHaveBeenCalledOnce();
    wanted.value = null;
    await nextTick();
    expect(value.value).toBeUndefined();
  });

  it('says what went wrong, tries again, and drops an answer that comes too late', async () => {
    const wanted = ref('a');
    const answers: ((answer: string) => void)[] = [];
    const load = vi.fn((_place: string) => new Promise<string>((resolve) => answers.push(resolve)));
    load.mockRejectedValueOnce(new Error('offline'));
    const { value, error, retry } = scope.run(() => useSettledLoad({ input: () => wanted.value, load }))!;
    await vi.waitFor(() => expect(error.value).not.toBeNull());
    retry();
    expect(error.value).toBeNull();
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    wanted.value = 'b';
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[0]!('late');
    await nextTick();
    expect(value.value).toBeUndefined();
    answers[1]!('right');
    await vi.waitFor(() => expect(value.value).toBe('right'));
  });
});

describe('useSpeciesLists', () => {
  function setUp(speciesCount: number | undefined) {
    const place = ref<OccurrenceFilter | null>(PLACE);
    const count = ref(speciesCount);
    const shown = ref<SpeciesList[]>(['found']);
    mocks.loadSpeciesList.mockImplementation(async ({ list }: { list: SpeciesList }) => [list]);
    const species = scope.run(() =>
      useSpeciesLists({ filter: () => place.value, speciesCount: () => count.value, shown: () => shown.value }),
    )!;
    const loaded = () => mocks.loadSpeciesList.mock.calls.map(([request]) => (request as { list: SpeciesList }).list);
    return { place, count, shown, species, loaded };
  }

  it('loads each list once it shows, and only the ones showing for the next place', async () => {
    const { place, count, shown, species, loaded } = setUp(undefined);
    await nextTick();
    expect(loaded()).toEqual([]);
    expect(species.isTooLarge.value).toBe(false);
    count.value = 100;
    await vi.waitFor(() => expect(species.lists.get('found')!.value.value).toEqual(['found']));
    shown.value = ['new'];
    await vi.waitFor(() => expect(species.lists.get('new')!.value.value).toEqual(['new']));
    expect(species.lists.get('found')!.value.value).toEqual(['found']);
    place.value = OTHER_PLACE;
    await vi.waitFor(() => expect(loaded()).toEqual(['found', 'new', 'new']));
    place.value = null;
    await nextTick();
    expect(species.lists.get('new')!.value.value).toBeUndefined();
  });

  it('lists only the most recorded of a place with too many', async () => {
    const { shown, species, loaded } = setUp(30_000);
    shown.value = ['found', 'gone'];
    await vi.waitFor(() => expect(loaded()).toEqual(['found']));
    expect(mocks.loadSpeciesList).toHaveBeenCalledWith(expect.objectContaining({ isWhole: false }), expect.anything());
    expect(species.isTooLarge.value).toBe(true);
  });
});

describe('useSpeciesYears', () => {
  const SETTLED = 250;

  function setUp() {
    vi.useFakeTimers();
    const place = ref<OccurrenceFilter | null>(PLACE);
    const keys = ref([1, 2]);
    const { figureOf } = scope.run(() =>
      useSpeciesYears({ filter: () => place.value, year: () => 2025, keys: () => keys.value }),
    )!;
    return { place, keys, figureOf };
  }

  it('asks once for each species that comes into view', async () => {
    mocks.speciesYearCounts.mockResolvedValue(
      new Map([
        [
          1,
          {
            years: new Map([
              [2025, 10],
              [2024, 5],
            ]),
          },
        ],
      ]),
    );
    const { keys, figureOf } = setUp();
    expect(figureOf(1)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(figureOf(1)).toEqual({ value: 10, usual: 1 });
    expect(figureOf(2)).toEqual({ value: 0, usual: 0 });
    keys.value = [2, 3];
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.speciesYearCounts).toHaveBeenLastCalledWith([3], PLACE, expect.anything());
    keys.value = [3];
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.speciesYearCounts).toHaveBeenCalledTimes(2);
  });

  it('starts again for another place, ignoring what the last one answers', async () => {
    const answers: (() => void)[] = [];
    mocks.speciesYearCounts.mockImplementation(
      () => new Promise((resolve) => answers.push(() => resolve(new Map([[1, { years: new Map([[2025, 7]]) }]])))),
    );
    const { place, figureOf } = setUp();
    await vi.advanceTimersByTimeAsync(SETTLED);
    place.value = OTHER_PLACE;
    answers[0]!();
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(figureOf(1)).toBeUndefined();
    answers[1]!();
    await vi.advanceTimersByTimeAsync(0);
    expect(figureOf(1)).toEqual({ value: 7, usual: 0 });
    place.value = null;
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(answers).toHaveLength(2);
  });

  it('asks again after a failure, but not after moving on', async () => {
    mocks.speciesYearCounts.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(new Map());
    const { keys, place } = setUp();
    await vi.advanceTimersByTimeAsync(SETTLED);
    keys.value = [2, 1];
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.speciesYearCounts).toHaveBeenLastCalledWith([2, 1], PLACE, expect.anything());
    const fails: (() => void)[] = [];
    mocks.speciesYearCounts.mockImplementationOnce(
      () => new Promise((_resolve, reject) => fails.push(() => reject(new Error('aborted')))),
    );
    keys.value = [5];
    await vi.advanceTimersByTimeAsync(SETTLED);
    place.value = OTHER_PLACE;
    fails[0]!();
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.speciesYearCounts).toHaveBeenLastCalledWith([5], OTHER_PLACE, expect.anything());
  });
});

it('useFixedRows draws only the rows in view, and a few past them', async () => {
  const observer = { observe: vi.fn(), disconnect: vi.fn() };
  let resized = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(onResize: () => void) {
        resized = onResize;
        return observer;
      }
    },
  );
  const scroller = ref<HTMLElement | null>(null);
  const rows = scope.run(() => useFixedRows(scroller, () => 100, 20))!;
  const box = document.createElement('div');
  Object.defineProperty(box, 'clientHeight', { value: 200 });
  scroller.value = box;
  await nextTick();
  expect(observer.observe).toHaveBeenCalledWith(box);
  resized();
  expect([rows.first.value, rows.last.value, rows.above.value, rows.below.value]).toEqual([0, 18, 0, 82 * 20]);
  box.scrollTop = 1000;
  rows.update();
  expect([rows.first.value, rows.last.value]).toEqual([42, 68]);
  scroller.value = null;
  await nextTick();
  expect(observer.observe).toHaveBeenCalledOnce();
  scope.stop();
  expect(observer.disconnect).toHaveBeenCalledTimes(3);
});

it('useMediaQuery follows the window until its scope ends', () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  window.matchMedia = vi.fn().mockReturnValue(media) as unknown as typeof window.matchMedia;
  const isWide = scope.run(() => useMediaQuery('(min-width: 1000px)'))!;
  expect(isWide.value).toBe(false);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  expect(isWide.value).toBe(true);
  scope.stop();
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  expect(isWide.value).toBe(true);
});

describe('useGisKeys', () => {
  function press(key: string, options: KeyboardEventInit = {}, target: Element = document.body) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
  }

  beforeEach(() => {
    $drawn.set([]);
    $draft.set(null);
    $isTableOpen.set(false);
    scope.run(() => useGisKeys());
  });

  it('starts each tool and puts it down', () => {
    const tools = ['a', 'R', 'c', 'm'].map((key) => {
      press(key);
      return $draft.get()!.tool;
    });
    expect(tools).toEqual(['polygon', 'rectangle', 'circle', 'line']);
    press('v');
    expect($draft.get()).toBeNull();
    $isReshaping.set(true);
    press('Escape');
    expect($isReshaping.get()).toBe(false);
    press('t');
    expect($isTableOpen.get()).toBe(true);
    press('q');
  });

  it('finishes a shape with Enter, but not when a button or the map has the key', () => {
    startDraft('line');
    const button = document.createElement('button');
    document.body.append(button);
    $draft.set({
      tool: 'line',
      places: [
        [0, 0],
        [1, 1],
      ],
    });
    press('Enter', {}, button);
    expect($drawn.get()).toEqual([]);
    press('Enter');
    expect($drawn.get()).toHaveLength(1);
    press('Enter');
  });

  it('undoes with Ctrl or ⌘ and Z, leaving the browser’s other keys', () => {
    startDraft('polygon');
    $draft.set({ tool: 'polygon', places: [[0, 0]] });
    expect(press('z', { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(press('a', { metaKey: true }).defaultPrevented).toBe(false);
    expect(press('z', { metaKey: true }).defaultPrevented).toBe(true);
    expect($draft.get()!.places).toEqual([]);
  });

  it('leaves alone what is typed, or already used, and stops with its scope', () => {
    const input = document.createElement('input');
    document.body.append(input);
    press('a', {}, input);
    press('a', { altKey: true });
    expect($draft.get()).toBeNull();
    scope.stop();
    press('a');
    expect($draft.get()).toBeNull();
  });
});

describe('useGisFigures', () => {
  const HEXES = [hexAt([0, 51], 4)!, hexAt([9, 51], 4)!];
  const VIEW = { box: { west: 0, south: 50, east: 10, north: 55 }, level: 4 } as const;
  const SETTLED = 800;

  /** Every hexagon is land, and badly recorded. */
  const coverageOf = async ({ groups }: { groups: (string | null)[] }) => ({
    hexes: HEXES,
    landOf: () => 100,
    groups: groups.map((reference) => ({ reference, title: '', ratings: () => ({ step: 1, records: 5 }) })),
  });

  beforeEach(() => {
    vi.useFakeTimers();
    $drawn.set([]);
    clearSelection();
    $gisView.set(null);
    $isTableOpen.set(false);
    $gisTab.set('overview');
    mocks.loadTotals.mockResolvedValue({ records: 10, species: 5, years: new Map() });
    mocks.loadYearComparison.mockResolvedValue('compared');
    mocks.loadCoverage.mockImplementation(coverageOf);
    mocks.loadSpeciesList.mockResolvedValue([]);
  });

  const listsAsked = () => mocks.loadSpeciesList.mock.calls.map(([request]) => (request as { list: string }).list);

  it('loads everything about the view once it has settled, and numbers its gaps', async () => {
    const figures = scope.run(() => useGisFigures())!;
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.loadTotals).not.toHaveBeenCalled();
    expect(figures.gaps.value).toBeNull();
    expect($listedGaps.get()).toEqual([]);

    $gisView.set(VIEW);
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(figures.totals.value.value).toMatchObject({ records: 10 });
    expect(figures.comparison.value.value).toBe('compared');
    const request = mocks.loadCoverage.mock.lastCall![0] as object;
    expect(request).toMatchObject({
      isSkippingSea: true,
      groups: [$ratedGroup.get(), null, 'Insecta.class.Arthropoda'],
    });
    expect(figures.rated.value!.reference).toBe($ratedGroup.get());
    expect($listedGaps.get()).toEqual(HEXES);
    expect(listsAsked()).toEqual(['gone', 'new', 'threatened']);
  });

  it('looks for no gaps in a single hexagon', async () => {
    mocks.loadCoverage.mockImplementation(async (request: { groups: (string | null)[] }) => ({
      ...(await coverageOf(request)),
      hexes: HEXES.slice(0, 1),
    }));
    pickHex(HEXES[0]!, false);
    const { gaps, rated } = scope.run(() => useGisFigures())!;
    await vi.advanceTimersByTimeAsync(1);
    expect(rated.value).toBeDefined();
    expect(gaps.value).toBeNull();
  });

  it('has no figures for a line', async () => {
    const corners: [number, number][] = [
      [0, 50],
      [1, 51],
    ];
    addItems([{ name: 'Walk', shape: { kind: 'line', corners } }]);
    scope.run(() => useGisFigures());
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(mocks.loadTotals).not.toHaveBeenCalled();
    expect(mocks.loadCoverage).not.toHaveBeenCalled();
  });

  it('loads only the species list showing', async () => {
    pickHex(HEXES[1]!, false);
    $gisTab.set('years');
    $speciesList.set('new');
    scope.run(() => useGisFigures());
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(listsAsked()).toEqual([]);
    $gisTab.set('species');
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(listsAsked()).toEqual(['new']);
    $speciesList.set('gone');
    $isTableOpen.set(true);
    $tableTab.set('hexagons');
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(listsAsked()).toEqual(['new']);
    $tableTab.set('species');
    await vi.advanceTimersByTimeAsync(SETTLED);
    expect(listsAsked()).toEqual(['new', 'gone']);
  });
});
