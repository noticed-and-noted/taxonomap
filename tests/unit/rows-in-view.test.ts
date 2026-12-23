// @vitest-environment jsdom
/** Which rows of a list count as in view, for looking them up. */
import { effectScope, nextTick, shallowRef } from 'vue';
import { useRowsInView } from '~/composables/useRowsInView';

/** Longer than the pause that counts as scrolling having stopped. */
const SETTLED_MS = 200;

let report: (entries: { target: Element; isIntersecting: boolean }[]) => void;
let watched: Element[] = [];

/** A list of rows with these species keys. */
function listOf(...keys: number[]) {
  const list = document.createElement('ul');
  list.innerHTML = keys.map((key) => `<li data-key="${key}"></li>`).join('');
  return list;
}

beforeEach(() => {
  vi.useFakeTimers();
  watched = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof report) {
        report = callback;
      }
      observe(row: Element) {
        watched.push(row);
      }
      disconnect() {
        watched = [];
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useRowsInView', () => {
  it('gives the rows in view once scrolling pauses', async () => {
    const list = listOf(1, 2, 3);
    const scope = effectScope();
    const inView = scope.run(() =>
      useRowsInView(
        () => null,
        () => list,
      ),
    )!;
    await nextTick();
    const [first, second] = watched;
    report([
      { target: first!, isIntersecting: true },
      { target: second!, isIntersecting: true },
    ]);
    expect(inView.value.size).toBe(0);
    report([{ target: first!, isIntersecting: false }]);
    vi.advanceTimersByTime(SETTLED_MS);
    expect([...inView.value]).toEqual([2]);
    scope.stop();
  });

  it('watches the new rows when the list changes, and none once disposed', async () => {
    const list = shallowRef<HTMLElement>();
    const scope = effectScope();
    scope.run(() =>
      useRowsInView(
        () => null,
        () => list.value,
      ),
    );
    await nextTick();
    expect(watched).toHaveLength(0);
    list.value = listOf(4, 5);
    await nextTick();
    await nextTick();
    expect(watched).toHaveLength(2);
    scope.stop();
    expect(watched).toHaveLength(0);
  });
});
