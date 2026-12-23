// @vitest-environment jsdom
/** One load for each filter, kept while it is wanted. */
import { effectScope, nextTick, shallowRef } from 'vue';
import { useFilterLoads } from '~/composables/useFilterLoads';
import type { OccurrenceFilter } from '~/lib/gbif';

const filter = (taxonKey: number): OccurrenceFilter => ({ taxonKey });
const settle = () => new Promise((resolve) => setTimeout(resolve));

function setUp(load: (filter: OccurrenceFilter, signal: AbortSignal) => Promise<number>, ...keys: number[]) {
  const filters = shallowRef(keys.map(filter));
  const spy = vi.fn(load);
  const scope = effectScope();
  const loader = scope.run(() => useFilterLoads(filters, spy))!;
  return { filters, spy, scope, ...loader };
}

it('loads each filter, and only the new ones when they change', async () => {
  const { filters, loads, spy, scope } = setUp(async ({ taxonKey }) => taxonKey! * 10, 1, 2);
  expect(loads.value).toEqual([
    { data: null, error: null },
    { data: null, error: null },
  ]);
  await settle();
  expect(loads.value.map((load) => load.data)).toEqual([10, 20]);
  filters.value = [filter(2), filter(3)];
  expect(loads.value.map((load) => load.data)).toEqual([20, null]);
  await nextTick();
  expect(loads.value.map((load) => load.data)).toEqual([20, null]);
  await settle();
  expect(loads.value.map((load) => load.data)).toEqual([20, 30]);
  expect(spy).toHaveBeenCalledTimes(3);
  scope.stop();
});

it('keeps one failure to itself, and tries only it again', async () => {
  let isDown = true;
  const { loads, retry, spy, scope } = setUp(
    async ({ taxonKey }) => {
      if (taxonKey === 2 && isDown) throw new Error('down');
      return taxonKey!;
    },
    1,
    2,
  );
  await settle();
  expect(loads.value.map((load) => Boolean(load.error))).toEqual([false, true]);
  isDown = false;
  retry();
  await settle();
  expect(loads.value.map((load) => load.data)).toEqual([1, 2]);
  expect(spy).toHaveBeenCalledTimes(3);
  scope.stop();
});

it('aborts what is no longer wanted, dropping its answer or failure, and never starts one still waiting', async () => {
  const signals: AbortSignal[] = [];
  const { filters, loads, spy } = setUp(
    (wanted, signal) => {
      signals.push(signal);
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => (wanted.taxonKey === 1 ? resolve(1) : reject(new Error('aborted'))));
      });
    },
    1,
    2,
    3,
  );
  await settle();
  // Two run at once, so the third is waiting.
  expect(spy).toHaveBeenCalledTimes(2);
  filters.value = [];
  await settle();
  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(spy).toHaveBeenCalledTimes(2);
  expect(loads.value).toEqual([]);
});
