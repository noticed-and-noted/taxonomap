/**
 * The hint beside the share button: after a while in a view that can be shared, a tip naming what the button makes,
 * with a sample of it. Each kind (a GIF in Analyse, an image in Explore and Near me) shows until it is closed or the
 * share card opens, and then never again in that browser.
 */
import { atom, computed } from 'nanostores';
import type { Theme } from '~/lib/basemaps';
import type { ShareHint } from '~/lib/map/shareControl';
import { currentTheme } from '~/lib/theme';
import { $mode } from './mode';
import { $tourOpen } from './onboarding';
import { prefersReducedMotion } from './reading';
import { $shareBlockedReason, $shareMakesGif, $shareOpen } from './share';

const HINT_DELAY_MS = 20_000;

/** What the share button makes: Analyse's GIF, or a still image. */
type HintKind = 'gif' | 'image';

/** The view a hint speaks for, as each has its own sample. */
type HintSubject = 'gif' | 'explore' | 'near';

/** A sample's files in one theme: moving, and a still for viewers who reduce motion (the same file for an image). */
interface SampleFiles {
  moving: string;
  still: string;
}

/** A hint's words and sample, in each theme, as the image starts in the page's. */
interface HintSample {
  kind: HintKind;
  text: string;
  alt: string;
  files: Record<Theme, SampleFiles>;
}

/** The same file whether or not motion is reduced. */
const stillFile = (path: string): SampleFiles => ({ moving: path, still: path });

// A GIF can't be paused, so viewers who reduce motion get its first frame.
const HINT_SAMPLES: Record<HintSubject, HintSample> = {
  gif: {
    kind: 'gif',
    text: 'Generate a GIF',
    alt: 'A sample GIF: barn swallow records on the map, month by month',
    files: {
      light: { moving: '/images/gif-preview-light.gif', still: '/images/gif-preview-light-still.jpg' },
      dark: { moving: '/images/gif-preview-dark.gif', still: '/images/gif-preview-dark-still.jpg' },
    },
  },
  explore: {
    kind: 'image',
    text: 'Generate an image',
    alt: 'A sample image: barn swallow records around the world',
    files: {
      light: stillFile('/images/image-preview-explore-light.jpg'),
      dark: stillFile('/images/image-preview-explore-dark.jpg'),
    },
  },
  near: {
    kind: 'image',
    text: 'Generate an image',
    alt: 'A sample image: records within 50 km of London, with the most recorded species',
    files: {
      light: stillFile('/images/image-preview-near-light.jpg'),
      dark: stillFile('/images/image-preview-near-dark.jpg'),
    },
  },
};

/** Where each kind's closing is remembered. */
export const HINT_CLOSED_KEYS: Record<HintKind, string> = { gif: 'gif-hint-closed', image: 'image-hint-closed' };

/** The view the hint would speak for now; null while there is nothing to share, or a tour is on screen. */
const $hintSubject = computed(
  [$mode, $shareBlockedReason, $shareMakesGif, $tourOpen],
  (mode, blockedReason, makesGif, isTourOpen) => {
    if (blockedReason !== null || isTourOpen) return null;
    if (makesGif) return 'gif';
    return mode === 'near' ? 'near' : 'explore';
  },
);

/** The hint beside the share button, or null. */
export const $shareHint = atom<ShareHint | null>(null);

/** Whether a kind's hint was put away on an earlier visit. */
function wasClosed(kind: HintKind): boolean {
  try {
    return localStorage.getItem(HINT_CLOSED_KEYS[kind]) !== null;
  } catch {
    // Storage unavailable (private mode, blocked): show it, as on a first visit.
    return false;
  }
}

const closedKinds = new Set<HintKind>();
if (typeof window !== 'undefined') {
  for (const kind of ['gif', 'image'] as const) if (wasClosed(kind)) closedKinds.add(kind);
}

/** A subject's hint, its sample in the page's theme, still or moving as the viewer's motion setting asks. */
function hintFor(subject: HintSubject): ShareHint {
  const sample = HINT_SAMPLES[subject];
  const files = sample.files[currentTheme()];
  const src = prefersReducedMotion() ? files.still : files.moving;
  return { text: sample.text, preview: { src, alt: sample.alt } };
}

/** Puts the current kind's hint away for good, remembered per browser: it was closed, or the card was opened. */
export function closeShareHint(): void {
  $shareHint.set(null);
  const subject = $hintSubject.get();
  if (subject === null) return;
  const { kind } = HINT_SAMPLES[subject];
  closedKinds.add(kind);
  try {
    localStorage.setItem(HINT_CLOSED_KEYS[kind], '1');
  } catch {
    /* Storage unavailable (private mode, blocked): it stays away on this page only. */
  }
}

/**
 * Points out the share button once a view that can be shared has shown for a while, as the button is easy to miss.
 * @returns A function that stops it.
 */
export function startShareHint(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopWatchingSubject = $hintSubject.subscribe((subject) => {
    clearTimeout(timer);
    $shareHint.set(null);
    if (subject === null || closedKinds.has(HINT_SAMPLES[subject].kind)) return;
    timer = setTimeout(() => $shareHint.set(hintFor(subject)), HINT_DELAY_MS);
  });
  const stopWatchingOpen = $shareOpen.subscribe((isOpen) => {
    if (!isOpen) return;
    clearTimeout(timer);
    closeShareHint();
  });
  const matchTheme = () => {
    const subject = $hintSubject.get();
    if ($shareHint.get() && subject !== null) $shareHint.set(hintFor(subject));
  };
  document.addEventListener('themechange', matchTheme);
  return () => {
    clearTimeout(timer);
    stopWatchingSubject();
    stopWatchingOpen();
    document.removeEventListener('themechange', matchTheme);
  };
}
