/** Year Zero's reel of years. */
import { effectScope } from 'vue';
import { REEL_YEAR_MS, useSpreadReel } from '~/composables/useSpreadReel';

const reading = vi.hoisted(() => ({ isReduced: false }));
vi.mock('~/stores/reading', () => ({ prefersReducedMotion: () => reading.isReduced }));

describe('useSpreadReel', () => {
  let scope: ReturnType<typeof effectScope>;
  let isReady = true;
  const reel = () => scope.run(() => useSpreadReel(() => isReady))!;

  beforeEach(() => {
    vi.useFakeTimers();
    scope = effectScope();
    isReady = true;
    reading.isReduced = false;
  });
  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
  });

  it('plays a year at a time, stops on the last and says so', () => {
    const { year, isPlaying, play } = reel();
    const ended = vi.fn();
    play(2000, 2002, ended);
    expect([year.value, isPlaying.value]).toEqual([2000, true]);
    vi.advanceTimersByTime(REEL_YEAR_MS);
    expect(year.value).toBe(2001);
    expect(ended).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REEL_YEAR_MS * 5);
    expect([year.value, isPlaying.value]).toEqual([2002, false]);
    expect(ended).toHaveBeenCalledOnce();
  });

  it('waits for the map', () => {
    const { year, play } = reel();
    isReady = false;
    play(2000, 2005);
    vi.advanceTimersByTime(REEL_YEAR_MS * 3);
    expect(year.value).toBe(2000);
  });

  it('starts again part way through, on one timer', () => {
    const { year, play } = reel();
    play(2000, 2010);
    vi.advanceTimersByTime(REEL_YEAR_MS * 2);
    play(1990, 2010);
    vi.advanceTimersByTime(REEL_YEAR_MS * 2);
    expect(year.value).toBe(1992);
  });

  it('shows one year, stopping the film', () => {
    const { year, isPlaying, play, show } = reel();
    play(2000, 2010);
    show(1995);
    vi.advanceTimersByTime(REEL_YEAR_MS * 3);
    expect([year.value, isPlaying.value]).toEqual([1995, false]);
  });

  it('goes straight to the end with reduced motion', () => {
    reading.isReduced = true;
    const { year, isPlaying, play } = reel();
    const ended = vi.fn();
    play(2000, 2010, ended);
    expect([year.value, isPlaying.value]).toEqual([2010, false]);
    expect(ended).toHaveBeenCalledOnce();
  });
});
