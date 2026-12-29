/** How the HDR mode looks: each of its effects on or off, remembered per browser. */
import { atom } from 'nanostores';

export const HDR_LOOK_KEY = 'map-hdr-look';

export interface HdrLook {
  /** Every dot's brightness from its records, not only the busiest's. */
  isFullRange: boolean;
  isNight: boolean;
  hasNames: boolean;
  /** Names over the light, dimmed. */
  hasClearNames: boolean;
  hasHeat: boolean;
  hasGroupColours: boolean;
  hasBloom: boolean;
  hasTwinkle: boolean;
  hasFlares: boolean;
  hasAtmosphere: boolean;
  hasTrails: boolean;
  /** Times the usual light. */
  strength: number;
  /** How far the light spreads, from 0 to 1. */
  spread: number;
}

/** The parts of the look that are on or off. */
export type HdrSwitch = Exclude<keyof HdrLook, 'strength' | 'spread'>;

export const DEFAULT_HDR_LOOK: HdrLook = {
  isFullRange: true,
  isNight: true,
  hasNames: true,
  hasClearNames: true,
  hasHeat: true,
  hasGroupColours: true,
  hasBloom: true,
  hasTwinkle: false,
  hasFlares: false,
  hasAtmosphere: true,
  hasTrails: false,
  strength: 1,
  spread: 0.5,
};

/** The sliders' ends. */
export const HDR_RANGES = { strength: { min: 0.25, max: 3 }, spread: { min: 0, max: 1 } } as const;

/** A saved value if it is one this version can use, else the usual one. */
function usable(key: keyof HdrLook, value: unknown): boolean | number {
  const usual = DEFAULT_HDR_LOOK[key];
  if (key === 'strength' || key === 'spread') {
    const { min, max } = HDR_RANGES[key];
    return typeof value === 'number' && value >= min && value <= max ? value : usual;
  }
  return typeof value === 'boolean' ? value : usual;
}

function saved(): HdrLook {
  try {
    const stored = (JSON.parse(localStorage.getItem(HDR_LOOK_KEY) ?? '{}') ?? {}) as Record<string, unknown>;
    const keys = Object.keys(DEFAULT_HDR_LOOK) as (keyof HdrLook)[];
    return Object.fromEntries(keys.map((key) => [key, usable(key, stored[key])])) as unknown as HdrLook;
  } catch {
    // Storage blocked or a corrupt value: start from the usual look.
    return DEFAULT_HDR_LOOK;
  }
}

export const $hdrLook = atom<HdrLook>(typeof window === 'undefined' ? DEFAULT_HDR_LOOK : saved());

/** Changes some of the look, keeping the rest. */
export function setHdrLook(change: Partial<HdrLook>): void {
  const next = { ...$hdrLook.get(), ...change };
  try {
    localStorage.setItem(HDR_LOOK_KEY, JSON.stringify(next));
  } catch {
    /* Storage unavailable (private mode, blocked): keep the in-memory choice. */
  }
  $hdrLook.set(next);
}
