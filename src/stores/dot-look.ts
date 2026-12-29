/** How the dots look, as the viewer set it in Dots' Settings, remembered per browser. */
import { atom } from 'nanostores';

export const DOT_LOOK_KEY = 'dots-look';

export interface DotLook {
  /** Whether the busiest dots go past white, where the screen can. */
  isHdr: boolean;
  /** How far the glow spreads, from 0 (none) to 1. */
  bloom: number;
  /** Times the usual light. */
  brightness: number;
  hasNames: boolean;
}

export const DEFAULT_DOT_LOOK: DotLook = { isHdr: true, bloom: 0.1, brightness: 1, hasNames: true };

/** The sliders' ends. */
export const DOT_LOOK_RANGES = { bloom: { min: 0, max: 1 }, brightness: { min: 0.25, max: 3 } } as const;

/** A saved value if it is one this version can use, else the usual one. */
function usable(key: keyof DotLook, value: unknown): boolean | number {
  const usual = DEFAULT_DOT_LOOK[key];
  if (key === 'bloom' || key === 'brightness') {
    const { min, max } = DOT_LOOK_RANGES[key];
    return typeof value === 'number' && value >= min && value <= max ? value : usual;
  }
  return typeof value === 'boolean' ? value : usual;
}

function saved(): DotLook {
  try {
    const stored = (JSON.parse(localStorage.getItem(DOT_LOOK_KEY) ?? '{}') ?? {}) as Record<string, unknown>;
    const keys = Object.keys(DEFAULT_DOT_LOOK) as (keyof DotLook)[];
    return Object.fromEntries(keys.map((key) => [key, usable(key, stored[key])])) as unknown as DotLook;
  } catch {
    // Storage blocked or a corrupt value: start from the usual look.
    return DEFAULT_DOT_LOOK;
  }
}

export const $dotLook = atom<DotLook>(typeof window === 'undefined' ? DEFAULT_DOT_LOOK : saved());

/** Changes some of the look, keeping the rest. */
export function setDotLook(change: Partial<DotLook>): void {
  const next = { ...$dotLook.get(), ...change };
  try {
    localStorage.setItem(DOT_LOOK_KEY, JSON.stringify(next));
  } catch {
    /* Storage unavailable (private mode, blocked): keep the in-memory choice. */
  }
  $dotLook.set(next);
}
