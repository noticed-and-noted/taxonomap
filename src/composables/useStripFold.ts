import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** A `results` container this short or shorter (in rem) folds its stats strip to one line. */
const FOLD_HEIGHT_REM = 40;

/** The nearest ancestor declared as the `results` size container. */
function resultsContainer(element: HTMLElement) {
  let ancestor = element.parentElement;
  while (ancestor && !getComputedStyle(ancestor).containerName.split(' ').includes('results')) {
    ancestor = ancestor.parentElement;
  }
  return ancestor;
}

/**
 * Whether `container` is short enough to fold the strip; rem follows the reading text size. A fully open bottom sheet
 * never is: on a phone it can still fall under the fold height, and full is where there's room for the whole strip.
 */
function isShort(container: HTMLElement) {
  if (container.closest('[data-sheet-full]')) return false;
  const remPixels = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return container.clientHeight <= FOLD_HEIGHT_REM * remPixels;
}

/**
 * Animates the strip's own height from `from` to its new one, in step with its transition group, so the content
 * below moves with the strip's box rather than jumping to where it ends up and leaving the figures over it.
 */
function followGroupHeight(strip: HTMLElement, from: number) {
  const to = strip.offsetHeight;
  const group = `::view-transition-group(${strip.style.viewTransitionName})`;
  const groupAnimation = document
    .getAnimations()
    .find((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement === group);
  if (!(groupAnimation?.effect instanceof KeyframeEffect) || from === to) return;
  // CSS puts the transition's easing on its keyframes; the timing alone says linear, and the box would lag the figures.
  const timing = groupAnimation.effect.getTiming();
  const easing = groupAnimation.effect.getKeyframes()[0]?.easing ?? 'ease';
  // Clipped while it grows or shrinks, so the strip's own content can't spill out should the transition end early.
  strip.style.overflow = 'clip';
  // No fill: the group's holds its end, but the strip must go back to its own height, or it stays at this one for good.
  const heightAnimation = strip.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    ...timing,
    easing,
    fill: 'none',
  });
  // A cancelled animation rejects; either way the strip is done changing height.
  void heightAnimation.finished.catch(() => undefined).then(() => strip.style.removeProperty('overflow'));
}

/**
 * Keeps the transition's parts on the live strip, which a sliding sheet carries along: the browser moves them from
 * where the strip was as the transition began to where it ends up, at its own pace, not with the sheet. Each frame
 * they're shifted by the gap between the strip's group and the strip (`--strip-drift`, global.css).
 * @returns Stops following.
 */
function followLiveStrip(strip: HTMLElement) {
  const root = document.documentElement;
  const group = `::view-transition-group(${strip.style.viewTransitionName})`;
  let frame = 0;
  const follow = () => {
    const groupTop = new DOMMatrixReadOnly(getComputedStyle(root, group).transform).m42;
    root.style.setProperty('--strip-drift', `${strip.getBoundingClientRect().top - groupTop}px`);
    frame = requestAnimationFrame(follow);
  };
  follow();
  return () => {
    cancelAnimationFrame(frame);
    root.style.removeProperty('--strip-drift');
  };
}

/**
 * Keeps the live strip and its transition in step, in height and in place, once the transition is ready.
 * @returns Stops following.
 */
function followTransition(strip: HTMLElement, fromHeight: number) {
  followGroupHeight(strip, fromHeight);
  return followLiveStrip(strip);
}

/**
 * Calls `onChange` when the container resizes, or its bottom sheet becomes fully open or stops being: a sheet dragged
 * all the way up only counts as full once let go, when the container no longer changes size.
 * @returns Stops watching.
 */
function watchRoom(container: HTMLElement, onChange: () => void) {
  const resizes = new ResizeObserver(onChange);
  resizes.observe(container);
  const sheetChanges = new MutationObserver(onChange);
  const sheet = container.closest('.bottom-sheet');
  if (sheet) sheetChanges.observe(sheet, { attributeFilter: ['data-sheet-full'] });
  return () => {
    resizes.disconnect();
    sheetChanges.disconnect();
  };
}

/**
 * Folds a stats strip to one line while its `results` container is short, morphing between the two as a view
 * transition where the browser has them. A container query can't do it: the fold must happen inside the transition.
 * @param strip The strip's root element.
 * @returns `isFolded`, and `isAnimating`, true while the strip's parts should carry their view-transition names.
 */
export function useStripFold(strip: Readonly<Ref<HTMLElement | undefined>>) {
  const isFolded = ref(false);
  const isAnimating = ref(false);
  let stopWatching = () => {};
  let container: HTMLElement | null | undefined;

  /** Folds or unfolds to match the container, animated where the browser can. */
  function sync() {
    if (!container || isAnimating.value) return;
    const folded = isShort(container);
    if (folded === isFolded.value) return;
    if (!document.startViewTransition) {
      isFolded.value = folded;
      return;
    }
    void animateTo(folded);
  }

  async function animateTo(folded: boolean) {
    isAnimating.value = true;
    await nextTick();
    // The page stays out of the transition, live underneath; only the strip's named parts move.
    document.documentElement.classList.add('strip-transition');
    const fromHeight = strip.value?.offsetHeight ?? 0;
    let stopFollowing = () => {};
    try {
      const transition = document.startViewTransition(() => {
        isFolded.value = folded;
        return nextTick();
      });
      transition.ready
        .then(() => (stopFollowing = strip.value ? followTransition(strip.value, fromHeight) : stopFollowing))
        // A skipped transition has nothing to keep in step with; the strip is already in its new place.
        .catch(() => undefined);
      await transition.finished;
    } finally {
      stopFollowing();
      document.documentElement.classList.remove('strip-transition');
      isAnimating.value = false;
    }
    // The panel may have moved on while the strip was animating.
    sync();
  }

  onMounted(() => {
    container = strip.value && resultsContainer(strip.value);
    if (!container) return;
    // The first measurement sets the strip as it starts, so a short panel opens folded rather than folding.
    isFolded.value = isShort(container);
    stopWatching = watchRoom(container, sync);
  });
  onBeforeUnmount(() => stopWatching());

  return { isFolded, isAnimating };
}
