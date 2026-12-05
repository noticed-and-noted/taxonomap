/**
 * How opaque the map's hexes are (map settings), remembered per browser. The
 * value is their opacity zoomed out; closer in they fade a touch further (see
 * `occOpacity` in lib/map/style.ts).
 */
import { atom } from 'nanostores';

export const HEX_OPACITY_KEY = 'map-hex-opacity';

export const DEFAULT_HEX_OPACITY = 0.78;

/** Fainter than this and the colours can't be told apart on the basemap. */
export const MIN_HEX_OPACITY = 0.2;

export const MAX_HEX_OPACITY = 1;

/** Keeps a stored or typed value inside the slider's range; anything unreadable falls back to the default. */
function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_HEX_OPACITY;
  return Math.min(MAX_HEX_OPACITY, Math.max(MIN_HEX_OPACITY, value));
}

function saved(): number {
  try {
    const stored = localStorage.getItem(HEX_OPACITY_KEY);
    return stored === null ? DEFAULT_HEX_OPACITY : clampOpacity(Number(stored));
  } catch {
    return DEFAULT_HEX_OPACITY;
  }
}

export const $hexOpacity = atom(typeof window === 'undefined' ? DEFAULT_HEX_OPACITY : saved());

/**
 * Set the hexes' opacity.
 * @param opacity From 0.2 to 1; values outside are clamped.
 */
export function setHexOpacity(opacity: number) {
  const clamped = clampOpacity(opacity);
  try {
    if (clamped === DEFAULT_HEX_OPACITY) localStorage.removeItem(HEX_OPACITY_KEY);
    else localStorage.setItem(HEX_OPACITY_KEY, String(clamped));
  } catch {
    /* Storage unavailable (private mode, blocked): keep the in-memory choice. */
  }
  $hexOpacity.set(clamped);
}
