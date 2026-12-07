/** A setting picked from a fixed set of choices and remembered in `localStorage` for the next visit. */
import { atom, type ReadableAtom } from 'nanostores';

export interface RememberedChoice<Name extends string> {
  /** The choice picked on this or an earlier visit; null until one is. */
  $choice: ReadableAtom<Name | null>;
  /** Picks a choice and remembers it. */
  choose: (name: Name) => void;
}

/** The name stored under the key, or null when there is none or it is no longer one of the choices. */
function savedName<Name extends string>(key: string, choices: Record<Name, unknown>): Name | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem(key);
    return stored !== null && Object.hasOwn(choices, stored) ? (stored as Name) : null;
  } catch {
    return null;
  }
}

/**
 * A choice remembered under `key`.
 * @param choices The choices on offer, keyed by name; a stored name not among them is ignored.
 */
export function rememberedChoice<Name extends string>(
  key: string,
  choices: Record<Name, unknown>,
): RememberedChoice<Name> {
  const $choice = atom<Name | null>(savedName(key, choices));
  const choose = (name: Name) => {
    try {
      localStorage.setItem(key, name);
    } catch {
      /* Storage unavailable (private mode, blocked): keep the in-memory choice. */
    }
    $choice.set(name);
  };
  return { $choice, choose };
}
