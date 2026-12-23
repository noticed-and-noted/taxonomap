/** What waits for the map: callbacks held until it has drawn. */
import { afterMapDrawn, MAX_MAP_WAIT_MS } from '~/lib/after-map';
import { $mapUnsupported, $viewCheck } from '~/stores/map-messages';

beforeEach(() => {
  vi.useFakeTimers();
  $mapUnsupported.set(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('afterMapDrawn', () => {
  it('runs once, at whichever comes first: the map settled, found unsupported, or the longest wait', () => {
    const triggers = [
      () => $viewCheck.set({ isEmpty: false }),
      () => $mapUnsupported.set(true),
      () => vi.advanceTimersByTime(MAX_MAP_WAIT_MS),
    ];
    for (const trigger of triggers) {
      const callback = vi.fn();
      afterMapDrawn(callback);
      expect(callback).not.toHaveBeenCalled();
      trigger();
      $viewCheck.set({ isEmpty: true });
      vi.advanceTimersByTime(MAX_MAP_WAIT_MS);
      expect(callback).toHaveBeenCalledTimes(1);
    }
  });

  it('never runs once cancelled', () => {
    const callback = vi.fn();
    afterMapDrawn(callback)();
    $viewCheck.set({ isEmpty: false });
    vi.advanceTimersByTime(MAX_MAP_WAIT_MS);
    expect(callback).not.toHaveBeenCalled();
  });
});
