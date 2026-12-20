/**
 * Opens and closes a results list's rows as a view transition, where the browser has them: the row's photo moves
 * into its details and its name slides into the photo's place. Only the row being opened or closed carries
 * view-transition names, so no other row animates.
 */
import { nextTick, ref, type Ref } from 'vue';
import { startListTransition } from './listTransition';

/** The parts of a row that move as it opens or closes. */
type MovingPart = 'photo' | 'name';

/**
 * @param prefix Starts each view-transition name, so two lists' rows never share one.
 * @param scroller The list's scroll box, which the animation is clipped to.
 * @returns `animating` (the row moving, or null), `transitionStyle(key, part)` for that row's photo and name, and
 *   `animate(key, update)` to run an update that opens or closes row `key`.
 */
export function useRowTransition(prefix: string, scroller: Readonly<Ref<HTMLElement | undefined>>) {
  const animating = ref<number | null>(null);

  /** A row part's view-transition name while that row moves; nothing otherwise. */
  function transitionStyle(key: number, part: MovingPart) {
    return animating.value === key ? { viewTransitionName: `${prefix}-${part}-${key}` } : undefined;
  }

  /** Runs `update`, which opens or closes row `key`, animated where the browser can. */
  function animate(key: number, update: () => Promise<void>) {
    if (!document.startViewTransition) {
      void update();
      return;
    }
    animating.value = key;
    // The names must be on the row before the transition snapshots it.
    void nextTick(async () => {
      try {
        await startListTransition(scroller.value, update);
      } finally {
        if (animating.value === key) animating.value = null;
      }
    });
  }

  return { animating, transitionStyle, animate };
}
