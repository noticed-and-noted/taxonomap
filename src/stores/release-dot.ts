/**
 * Whether the viewer has yet to see this version's release: the logo menu's mark and its What's new row carry a dot
 * until What's new is hovered, focused or tapped. The version seen is remembered in `localStorage`, so a new version
 * (package.json's, set on each release) brings the dot back.
 */
const SEEN_RELEASE_KEY = 'seen-release';

const currentVersion = import.meta.env.PUBLIC_APP_VERSION ?? '';

/** Whether this version is new to the viewer, a first visit included. */
export function isReleaseUnseen(): boolean {
  try {
    return localStorage.getItem(SEEN_RELEASE_KEY) !== currentVersion;
  } catch {
    // Storage unavailable (private mode, blocked): no dot, as it could never be put away.
    return false;
  }
}

/** Remembers this version as seen. */
export function markReleaseSeen(): void {
  try {
    localStorage.setItem(SEEN_RELEASE_KEY, currentVersion);
  } catch {
    /* Storage unavailable: isReleaseUnseen already shows no dot. */
  }
}
