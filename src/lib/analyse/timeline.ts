/**
 * The value `delta` steps from `current`, wrapping round between `first` and `last` (inclusive), so playback loops.
 * @returns A value from `first` to `last`.
 */
export function wrapStep(current: number, delta: number, first: number, last: number): number {
  const span = last - first + 1;
  return first + ((((current - first + delta) % span) + span) % span);
}

/** How fast Analyse plays through its bars: a step every so many milliseconds, and its name in Settings. */
export const PLAYBACK_SPEEDS = {
  slow: { intervalMs: 2000, label: 'Slow' },
  normal: { intervalMs: 1000, label: 'Normal' },
  fast: { intervalMs: 500, label: 'Fast' },
} as const;
export type PlaybackSpeed = keyof typeof PLAYBACK_SPEEDS;
export const PLAYBACK_SPEED_NAMES = Object.keys(PLAYBACK_SPEEDS) as PlaybackSpeed[];
