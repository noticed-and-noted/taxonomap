// @vitest-environment jsdom
/** useStripFold: the stats strip folds while its results container is short, by view transition where the browser has one. */
import { createApp, defineComponent, h, ref } from 'vue';
import { useStripFold } from '~/composables/useStripFold';

const REM_PIXELS = 16;
const TALL = 1000;
const SHORT = 300;

/** A stand-in for the animation the browser runs on the strip's transition group. */
class FakeKeyframeEffect {
  pseudoElement = '::view-transition-group(stats)';
  getTiming = () => ({ duration: 250 });
  getKeyframes: () => { easing?: string }[] = () => [{ easing: 'ease-out' }];
}

let observed: (() => void) | undefined;
let containerHeight: number;
let stripHeight: number;
let animations: { effect: unknown }[];
let animate: ReturnType<typeof vi.fn>;
let disconnect: ReturnType<typeof vi.fn>;

/** Mounts a strip inside a `results` container, returning the composable's state and the elements. */
function mountStrip({ hasContainer = true, inside = document.body } = {}) {
  const container = document.createElement('div');
  container.className = hasContainer ? 'results' : 'plain';
  Object.defineProperty(container, 'clientHeight', { get: () => containerHeight });
  const strip = document.createElement('div');
  strip.style.viewTransitionName = 'stats';
  Object.defineProperty(strip, 'offsetHeight', { get: () => stripHeight });
  Object.defineProperty(strip, 'animate', { value: animate });
  container.append(strip);
  inside.append(container);
  const stripRef = ref<HTMLElement | undefined>(strip);
  let state!: ReturnType<typeof useStripFold>;
  const app = createApp(
    defineComponent({
      setup() {
        state = useStripFold(stripRef);
        return () => h('div');
      },
    }),
  );
  app.mount(document.createElement('div'));
  return { ...state, strip, stripRef, app };
}

/** Lets pending promises and view-transition steps finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Resizes the container and tells the observer. */
function resizeTo(height: number) {
  containerHeight = height;
  observed!();
}

/** A transition whose ready and finished promises resolve, running its update callback. */
function stubTransition(ready: Promise<void> = Promise.resolve(), heightAfter = stripHeight) {
  document.startViewTransition = vi.fn((update: () => unknown) => {
    void update();
    stripHeight = heightAfter;
    return { ready, finished: Promise.resolve() };
  }) as unknown as typeof document.startViewTransition;
}

beforeEach(() => {
  containerHeight = TALL;
  stripHeight = 100;
  animations = [];
  observed = undefined;
  animate = vi.fn(() => ({ finished: Promise.resolve() }));
  disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        observed = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  vi.stubGlobal('KeyframeEffect', FakeKeyframeEffect);
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m42 = 4;
    },
  );
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 7),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  document.getAnimations = (() => animations) as unknown as typeof document.getAnimations;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    (element: Element, pseudo?: string | null) =>
      ({
        containerName: element.classList.contains('results') ? 'results' : '',
        fontSize: `${REM_PIXELS}px`,
        transform: pseudo ? 'matrix(1,0,0,1,0,0)' : '',
      }) as unknown as CSSStyleDeclaration,
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10 } as DOMRect);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'startViewTransition');
  document.body.replaceChildren();
  document.documentElement.removeAttribute('style');
});

describe('useStripFold without a view transition', () => {
  it('opens folded in a short container, and follows it as it resizes', () => {
    containerHeight = SHORT;
    const { isFolded } = mountStrip();
    expect(isFolded.value).toBe(true);
    resizeTo(SHORT + 10);
    expect(isFolded.value).toBe(true);
    resizeTo(TALL);
    expect(isFolded.value).toBe(false);
  });

  it('stays unfolded in a fully open bottom sheet, however short', () => {
    containerHeight = SHORT;
    const container = document.createElement('div');
    container.dataset.sheetFull = '';
    document.body.append(container);
    const { isFolded } = mountStrip({ inside: container });
    expect(isFolded.value).toBe(false);
  });

  it('unfolds when its sheet snaps fully open without resizing', async () => {
    containerHeight = SHORT;
    const sheet = document.createElement('div');
    sheet.className = 'bottom-sheet';
    document.body.append(sheet);
    const { isFolded } = mountStrip({ inside: sheet });
    expect(isFolded.value).toBe(true);
    sheet.dataset.sheetFull = '';
    await settle();
    expect(isFolded.value).toBe(false);
  });

  it('does nothing without a results container to watch, and stops watching when unmounted', () => {
    const { isFolded, app } = mountStrip({ hasContainer: false });
    expect(isFolded.value).toBe(false);
    expect(observed).toBeUndefined();

    const watched = mountStrip();
    watched.app.unmount();
    expect(disconnect).toHaveBeenCalled();
    app.unmount();
  });
});

describe('useStripFold with a view transition', () => {
  it('folds inside the transition, growing the strip in step with its group and following it live', async () => {
    stubTransition(Promise.resolve(), 40);
    animations = [{ effect: null }, { effect: new FakeKeyframeEffect() }];
    const { isFolded, isAnimating, strip } = mountStrip();
    resizeTo(SHORT);
    resizeTo(SHORT);
    expect(isAnimating.value).toBe(true);
    await settle();
    expect(isFolded.value).toBe(true);
    expect(animate).toHaveBeenCalledWith([{ height: '100px' }, { height: '40px' }], {
      duration: 250,
      easing: 'ease-out',
      fill: 'none',
    });
    expect(isAnimating.value).toBe(false);
    expect(strip.style.overflow).toBe('');
    expect(document.documentElement.classList.contains('strip-transition')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--strip-drift')).toBe('');
    expect(cancelAnimationFrame).toHaveBeenCalledWith(7);
  });

  it('keeps the strip as it is when the group has no animation or the height does not change', async () => {
    stubTransition();
    const { isFolded } = mountStrip();
    resizeTo(SHORT);
    await settle();
    expect(isFolded.value).toBe(true);

    animations = [{ effect: new FakeKeyframeEffect() }];
    stripHeight = 100;
    resizeTo(TALL);
    await settle();
    expect(isFolded.value).toBe(false);
    expect(animate).not.toHaveBeenCalled();
  });

  it('falls back to ease when the group animation names no easing', async () => {
    stubTransition(Promise.resolve(), 40);
    const effect = new FakeKeyframeEffect();
    effect.getKeyframes = () => [];
    animations = [{ effect }];
    const { strip } = mountStrip();
    resizeTo(SHORT);
    await settle();
    expect(animate.mock.calls[0]![1]).toMatchObject({ easing: 'ease' });
    expect(strip.style.overflow).toBe('');
  });

  it('settles when the transition is skipped or the strip has gone, and re-syncs if the panel moved on', async () => {
    stubTransition(Promise.reject(new Error('skipped')));
    const { isFolded, stripRef } = mountStrip();
    stripRef.value = undefined;
    resizeTo(SHORT);
    containerHeight = TALL;
    await settle();
    await settle();
    expect(isFolded.value).toBe(false);
    expect(document.startViewTransition).toHaveBeenCalledTimes(2);
  });

  it('has nothing to follow once the strip has gone', async () => {
    stubTransition();
    const { isFolded, stripRef } = mountStrip();
    stripRef.value = undefined;
    resizeTo(SHORT);
    await settle();
    expect(isFolded.value).toBe(true);
    expect(animate).not.toHaveBeenCalled();
  });

  it('lets the strip go back to its own height when its height animation is cancelled', async () => {
    stubTransition(Promise.resolve(), 40);
    animations = [{ effect: new FakeKeyframeEffect() }];
    animate.mockReturnValue({ finished: Promise.reject(new Error('cancelled')) });
    const { strip } = mountStrip();
    resizeTo(SHORT);
    await settle();
    expect(strip.style.overflow).toBe('');
  });
});
