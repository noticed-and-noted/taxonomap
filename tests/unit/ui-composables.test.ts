// @vitest-environment jsdom
/** The small interaction composables: dragging, swiping, menus, scroll fades, settled search text and photo loading. */
import { createApp, effectScope, nextTick, ref } from 'vue';
import { useDismiss } from '~/composables/useDismiss';
import { useDragScroll } from '~/composables/useDragScroll';
import { useHoverMenu } from '~/composables/useHoverMenu';
import { useKeyboardInset } from '~/composables/useKeyboardInset';
import { usePhotoPreload } from '~/composables/usePhotoPreload';
import { useScrollFade } from '~/composables/useScrollFade';
import { useSettledQuery } from '~/composables/useSettledQuery';
import { useSwipe } from '~/composables/useSwipe';
import { useThumbnail } from '~/composables/useThumbnail';
import { $requestCounts, resetRequestCounts, type UsableImage } from '~/lib/gbif';
import { SEARCH_DEBOUNCE_MS } from '~/lib/util/debounce';

const GBIF_PHOTO: UsableImage = { url: 'https://photos.test/a.jpg', licence: 'CC0', occurrenceKey: 1, datasetKey: 'd' };
const inatPhoto = (id: number): UsableImage => ({
  source: 'inat',
  photoId: id,
  licence: 'CC-BY',
  url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/square.jpg`,
});

/** A pointer event with just the fields the composables read. */
const pointer = (fields: Partial<PointerEvent>) => ({ pointerType: 'mouse', button: 0, ...fields }) as PointerEvent;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetRequestCounts();
});

describe('useDragScroll', () => {
  function setUp() {
    const element = document.createElement('div');
    element.scrollLeft = 100;
    const box = ref<HTMLElement | undefined>(element);
    return { element, box, ...useDragScroll(box) };
  }

  const move = (clientX: number) => window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX }));

  it('scrolls the box with a mouse drag, then swallows the click it ends with', () => {
    const { element, onPointerDown, onClickCapture } = setUp();
    onPointerDown(pointer({ clientX: 50 }));
    move(52);
    expect(element.scrollLeft).toBe(100);
    move(30);
    expect(element.scrollLeft).toBe(120);
    window.dispatchEvent(new Event('pointerup'));
    move(0);
    expect(element.scrollLeft).toBe(120);

    const click = { stopPropagation: vi.fn(), preventDefault: vi.fn() } as unknown as MouseEvent;
    onClickCapture(click);
    expect(click.preventDefault).toHaveBeenCalled();
    onClickCapture(click);
    expect(click.preventDefault).toHaveBeenCalledTimes(1);
  });

  it('ignores touch, other buttons, and a box that has gone', () => {
    const { element, box, onPointerDown } = setUp();
    onPointerDown(pointer({ pointerType: 'touch', clientX: 50 }));
    onPointerDown(pointer({ button: 2, clientX: 50 }));
    move(0);
    expect(element.scrollLeft).toBe(100);

    onPointerDown(pointer({ clientX: 50 }));
    box.value = undefined;
    move(0);
    window.dispatchEvent(new Event('pointercancel'));
    onPointerDown(pointer({ clientX: 50 }));
    expect(element.scrollLeft).toBe(100);
  });
});

/** Runs a composable inside a mounted component, so its mount and unmount hooks fire. */
function mount<Result>(composable: () => Result) {
  let result!: Result;
  const app = createApp({
    setup() {
      result = composable();

      return () => null;
    },
  });
  app.mount(document.createElement('div'));

  return { result, unmount: () => app.unmount() };
}

/** A menu in the page: its outer element and the button inside it. */
function menuElements() {
  const root = document.createElement('div');
  const trigger = document.createElement('button');
  root.append(trigger);
  document.body.append(root);

  return { root, trigger };
}

const press = (target: EventTarget) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
const keyDown = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key }));

describe('useDismiss', () => {
  it('closes on Escape or a press outside, until its component goes', () => {
    const { root } = menuElements();
    const close = vi.fn();
    const { unmount } = mount(() => useDismiss(ref(root), close));

    press(root);
    keyDown('Enter');
    expect(close).not.toHaveBeenCalled();
    press(document.body);
    keyDown('Escape');
    expect(close).toHaveBeenCalledTimes(2);

    unmount();
    press(document.body);
    keyDown('Escape');
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('hands focus from an open menu back to its button on Escape', () => {
    const { root, trigger } = menuElements();
    const item = root.appendChild(document.createElement('button'));
    trigger.setAttribute('aria-expanded', 'true');
    mount(() => useDismiss(ref(root), vi.fn(), ref(trigger)));

    item.focus();
    keyDown('Escape');
    expect(document.activeElement).toBe(trigger);
  });
});

describe('useHoverMenu', () => {
  function setUp() {
    const { root, trigger } = menuElements();
    const { result } = mount(() => useHoverMenu(ref(root), ref(trigger)));

    return { trigger, ...result };
  }

  it('opens as a mouse arrives, stays open on its click and closes as it leaves', () => {
    const { isOpen, rootEvents, triggerEvents } = setUp();
    rootEvents.pointerenter(pointer({ pointerType: 'touch' }));
    expect(isOpen.value).toBe(false);

    rootEvents.pointerenter(pointer({}));
    triggerEvents.pointerdown(pointer({}));
    triggerEvents.click();
    expect(isOpen.value).toBe(true);

    rootEvents.pointerleave(pointer({ pointerType: 'touch' }));
    expect(isOpen.value).toBe(true);
    rootEvents.pointerleave(pointer({}));
    expect(isOpen.value).toBe(false);
  });

  it('toggles by tap or keyboard, and closes as focus leaves, on Escape or after a pick', () => {
    const { trigger, isOpen, rootEvents, triggerEvents, closeToTrigger } = setUp();
    triggerEvents.pointerdown(pointer({ pointerType: 'touch' }));
    triggerEvents.click();
    expect(isOpen.value).toBe(true);
    triggerEvents.click();
    expect(isOpen.value).toBe(false);

    triggerEvents.click();
    rootEvents.focusout({ relatedTarget: trigger } as unknown as FocusEvent);
    expect(isOpen.value).toBe(true);
    rootEvents.focusout({ relatedTarget: document.body } as unknown as FocusEvent);
    expect(isOpen.value).toBe(false);

    triggerEvents.click();
    keyDown('Escape');
    expect(isOpen.value).toBe(false);

    triggerEvents.click();
    closeToTrigger();
    expect(isOpen.value).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});

describe('useScrollFade', () => {
  it('fades each edge with more content beyond it', () => {
    const element = document.createElement('div');
    Object.defineProperties(element, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 300 },
      clientWidth: { value: 100 },
      scrollWidth: { value: 100 },
    });
    element.scrollTop = 50;
    const box = ref<HTMLElement | undefined>(element);
    const fades = useScrollFade(box);
    fades.update();
    expect([fades.fadeTop.value, fades.fadeBottom.value, fades.fadeLeft.value, fades.fadeRight.value]).toEqual([
      true,
      true,
      false,
      false,
    ]);
    box.value = undefined;
    fades.update();
    expect(fades.fadeTop.value || fades.fadeBottom.value || fades.fadeLeft.value || fades.fadeRight.value).toBe(false);
  });
});

describe('useSettledQuery', () => {
  it('follows the text once typing pauses, and clears at once', async () => {
    vi.useFakeTimers();
    const scope = effectScope();
    const query = ref('');
    const { settled, isSettling } = scope.run(() => useSettledQuery(query))!;
    query.value = 'rob';
    await nextTick();
    expect(isSettling.value).toBe(true);
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(settled.value).toBe('rob');
    expect(isSettling.value).toBe(false);

    query.value = 'robin';
    await nextTick();
    query.value = ' ';
    await nextTick();
    expect(settled.value).toBe(' ');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(settled.value).toBe(' ');
    scope.stop();
  });
});

describe('useSwipe', () => {
  function drag(swipe: ReturnType<typeof useSwipe>, deltaX: number, deltaY: number, pointerType = 'touch') {
    swipe.onPointerDown(pointer({ pointerType, clientX: 100, clientY: 100 }));
    swipe.onPointerUp(pointer({ clientX: 100 + deltaX, clientY: 100 + deltaY }));
  }

  it('turns long touch drags into steps, sideways or upright', () => {
    const onSideways = vi.fn();
    const onUpright = vi.fn();
    const swipe = useSwipe({ onSideways, onUpright });
    drag(swipe, -60, 5);
    drag(swipe, 60, 5);
    drag(swipe, 20, 5);
    drag(swipe, 5, -60);
    drag(swipe, 5, 60);
    drag(swipe, 5, 20);
    expect(onSideways.mock.calls).toEqual([[1], [-1]]);
    expect(onUpright.mock.calls).toEqual([[1], [-1]]);
  });

  it('ignores mouse drags, cancelled gestures and upright swipes without a handler', () => {
    const onSideways = vi.fn();
    const swipe = useSwipe({ onSideways });
    drag(swipe, -60, 0, 'mouse');
    swipe.onPointerDown(pointer({ pointerType: 'touch', clientX: 100, clientY: 100 }));
    swipe.onPointerCancel();
    swipe.onPointerUp(pointer({ clientX: 0, clientY: 100 }));
    drag(swipe, 0, -60);
    expect(onSideways).not.toHaveBeenCalled();
  });

  it('swipes only while the caller allows it, asking as the touch starts and as it ends', () => {
    const onSideways = vi.fn();
    let isAllowed = false;
    const swipe = useSwipe({ onSideways, canSwipe: () => isAllowed });
    drag(swipe, -60, 0);
    isAllowed = true;
    swipe.onPointerDown(pointer({ pointerType: 'touch', clientX: 100, clientY: 100 }));
    isAllowed = false;
    swipe.onPointerUp(pointer({ clientX: 0, clientY: 100 }));
    isAllowed = true;
    swipe.onPointerUp(pointer({ clientX: 0, clientY: 100 }));
    expect(onSideways).not.toHaveBeenCalled();
    drag(swipe, -60, 0);
    expect(onSideways).toHaveBeenCalledOnce();
  });
});

describe('useThumbnail', () => {
  it('counts a loaded or broken thumbnail once it has a source', () => {
    const image = ref<UsableImage | undefined>(GBIF_PHOTO);
    const thumb = useThumbnail(image);
    expect(thumb.src.value).toContain('/v1/image/cache/400x/occurrence/1/');
    thumb.onLoad();
    thumb.onError();
    expect([thumb.loaded.value, thumb.broken.value]).toEqual([true, true]);
    expect($requestCounts.get().image).toBe(2);

    image.value = undefined;
    const small = useThumbnail(image, '200x');
    expect(small.src.value).toBeUndefined();
    small.onLoad();
    small.onError();
    expect($requestCounts.get().image).toBe(2);
  });
});

describe('usePhotoPreload', () => {
  /** Images the composable creates, so a test can fire their load or error. */
  function stubImages() {
    class FakeImage {
      decoding = '';
      crossOrigin: string | null = null;
      src = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        created.push(this);
      }
    }
    const created: FakeImage[] = [];
    vi.stubGlobal('Image', FakeImage);
    return created;
  }

  it('preloads each photo once, settling it when it loads', () => {
    const created = stubImages();
    const photos = usePhotoPreload();
    photos.preload(undefined);
    photos.preload(GBIF_PHOTO);
    photos.preload(GBIF_PHOTO);
    expect(created).toHaveLength(1);
    expect(created[0]!.crossOrigin).toBeNull();
    created[0]!.onload!();
    expect(photos.settled.has(created[0]!.src)).toBe(true);
    photos.preload(GBIF_PHOTO);
    expect(created).toHaveLength(1);
    expect($requestCounts.get().image).toBe(1);
  });

  it('retries an iNaturalist photo without CORS, then marks it failed', () => {
    const created = stubImages();
    const photos = usePhotoPreload();
    photos.preload(inatPhoto(1));
    expect(created[0]!.crossOrigin).toBe('anonymous');
    created[0]!.onerror!();
    expect(created).toHaveLength(2);
    expect(created[1]!.crossOrigin).toBeNull();
    created[1]!.onerror!();
    expect(photos.failed.has(created[1]!.src)).toBe(true);
    photos.settle(created[1]!.src, true);
    expect($requestCounts.get().image).toBe(1);
  });

  it('remounts a shown photo for a retry without CORS, else marks it failed', () => {
    const photos = usePhotoPreload();
    const url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/2/large.jpg?x-cors';
    photos.onError(url);
    expect(photos.attempt.value).toBe(1);
    photos.onError(url);
    expect(photos.failed.has(url)).toBe(true);
  });
});

describe('record list scrolling', () => {
  /** A list box inside a scrolling panel, with a row and its details row. */
  function listInPanel(boxRect: DOMRect, panelRect?: DOMRect) {
    const panel = document.createElement('div');
    if (panelRect) panel.className = 'overflow-y-auto';
    panel.getBoundingClientRect = () => panelRect ?? new DOMRect();
    const box = document.createElement('div');
    box.getBoundingClientRect = () => boxRect;
    panel.append(box);
    const row = document.createElement('div');
    const details = document.createElement('div');
    box.append(row, details);
    document.body.append(panel);
    const place = (element: HTMLElement, top: number, height: number) =>
      (element.getBoundingClientRect = () => new DOMRect(0, top, 100, height));
    return { box, row, details, place };
  }

  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.className = '';
  });

  it('scrolls the list up to a row above it, and down to details below the panel’s edge', async () => {
    const { revealInList } = await import('~/components/organisms/cell/listTransition');
    const { box, row, details, place } = listInPanel(new DOMRect(0, 100, 100, 400), new DOMRect(0, 0, 100, 300));
    box.scrollTop = 200;
    place(row, 50, 20);
    place(details, 70, 40);
    revealInList(box, details);
    expect(box.scrollTop).toBe(150);

    place(row, 250, 20);
    place(details, 270, 60);
    revealInList(box, details);
    expect(box.scrollTop).toBe(180);

    place(row, 150, 20);
    place(details, 170, 20);
    revealInList(box, details);
    expect(box.scrollTop).toBe(180);
  });

  it('keeps a lone row in view, and does nothing without a row or a list', async () => {
    const { revealInList } = await import('~/components/organisms/cell/listTransition');
    const { box, row, place } = listInPanel(new DOMRect(0, 100, 100, 100));
    row.remove();
    const lone = box.firstElementChild as HTMLElement;
    box.scrollTop = 0;
    place(lone, 180, 60);
    revealInList(box, lone);
    expect(box.scrollTop).toBe(40);
    revealInList(box, null);
    revealInList(undefined, lone);
    expect(box.scrollTop).toBe(40);
  });

  it('clips the view transition to the list while it runs', async () => {
    const { startListTransition } = await import('~/components/organisms/cell/listTransition');
    const { box } = listInPanel(new DOMRect(10, 100, 200, 400), new DOMRect(0, 0, 300, 300));
    const root = document.documentElement;
    let wasClipped = false;
    document.startViewTransition = ((update: () => Promise<void>) => {
      wasClipped = root.classList.contains('list-transition');
      return { finished: update() };
    }) as never;
    await startListTransition(box, async () => {});
    expect(wasClipped).toBe(true);
    expect(root.style.getPropertyValue('--list-clip')).toBe('rect(100px 210px 300px 10px)');
    expect(root.classList.contains('list-transition')).toBe(false);
    await startListTransition(undefined, async () => {});
    expect(root.classList.contains('list-transition')).toBe(false);
  });
});

describe('useRowTransition', () => {
  const dropViewTransitions = () => Reflect.deleteProperty(document, 'startViewTransition');
  beforeEach(dropViewTransitions);
  afterEach(dropViewTransitions);

  it('opens a row at once where the browser has no view transitions', async () => {
    const { useRowTransition } = await import('~/components/organisms/cell/useRowTransition');
    const rows = useRowTransition('rec', ref());
    const update = vi.fn(async () => {});
    rows.animate(1, update);
    expect(update).toHaveBeenCalledOnce();
    expect(rows.animating.value).toBeNull();
  });

  it('names only the moving row’s photo and name, until its own transition ends', async () => {
    const { useRowTransition } = await import('~/components/organisms/cell/useRowTransition');
    const finishes: (() => void)[] = [];
    document.startViewTransition = ((update: () => Promise<void>) => ({
      finished: update().then(() => new Promise<void>((resolve) => finishes.push(resolve))),
    })) as never;
    const rows = useRowTransition('rec', ref());

    rows.animate(1, async () => {});
    expect(rows.transitionStyle(1, 'photo')).toEqual({ viewTransitionName: 'rec-photo-1' });
    expect(rows.transitionStyle(2, 'name')).toBeUndefined();
    await vi.waitFor(() => expect(finishes).toHaveLength(1));

    // A second row starts moving before the first finishes: the first's end leaves it named.
    rows.animate(2, async () => {});
    await vi.waitFor(() => expect(finishes).toHaveLength(2));
    finishes[0]!();
    await vi.waitFor(() => expect(rows.transitionStyle(1, 'photo')).toBeUndefined());
    expect(rows.animating.value).toBe(2);
    finishes[1]!();
    await vi.waitFor(() => expect(rows.animating.value).toBeNull());
  });
});

describe('useDialSpin', () => {
  /** A dial of 20 steps 10 px apart, resting on step 5, whose picks move it. */
  async function dial() {
    const { useDialSpin } = await import('~/composables/useDialSpin');
    const position = ref(5);
    const pickSlot = vi.fn((slot: number) => (position.value = slot));
    const onDragStart = vi.fn();
    const clampPosition = (value: number) => Math.min(20, Math.max(0, value));
    const spin = useDialSpin({ stepPx: 10, position, clampPosition, pickSlot, onDragStart });
    const setPointerCapture = vi.fn();
    const press = (fields: Partial<PointerEvent>) =>
      pointer({ pointerId: 1, currentTarget: { setPointerCapture } as never, ...fields });
    return { spin, position, pickSlot, onDragStart, setPointerCapture, press };
  }

  it('leaves a tap, another button or another pointer to the steps’ own clicks', async () => {
    const { spin, pickSlot, press } = await dial();
    spin.onPointerDown(press({ button: 2, clientX: 100, timeStamp: 0 }));
    spin.onPointerMove(press({ clientX: 50, timeStamp: 10 }));
    expect(spin.isDragging.value).toBe(false);

    spin.onPointerDown(press({ clientX: 100, timeStamp: 0 }));
    spin.onPointerMove(press({ pointerId: 2, clientX: 50, timeStamp: 10 }));
    spin.onPointerMove(press({ clientX: 102, timeStamp: 10 }));
    spin.onPointerUp(press({ pointerId: 2, timeStamp: 20 }));
    expect(spin.isDragging.value).toBe(false);
    spin.onPointerUp(press({ timeStamp: 20 }));
    expect(pickSlot).not.toHaveBeenCalled();
    expect(spin.shownPosition.value).toBe(5);
  });

  it('follows a drag step by step, then coasts a flick on to a step within the ends', async () => {
    const { spin, pickSlot, onDragStart, setPointerCapture, press } = await dial();
    spin.onPointerDown(press({ clientX: 100, timeStamp: 0 }));
    spin.onPointerMove(press({ clientX: 80, timeStamp: 10 }));
    expect(onDragStart).toHaveBeenCalledOnce();
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(spin.shownPosition.value).toBe(7);
    expect(pickSlot).toHaveBeenLastCalledWith(7);

    // A second sample at the same moment adds no speed, and the dial is already on its step.
    spin.onPointerMove(press({ clientX: 80, timeStamp: 10 }));
    expect(pickSlot).toHaveBeenCalledOnce();

    spin.onPointerUp(press({ timeStamp: 20 }));
    expect(pickSlot).toHaveBeenLastCalledWith(20);
    expect(spin.isSettling.value).toBe(true);
    expect(spin.isDragging.value).toBe(false);
    spin.onSettled();
    expect(spin.isSettling.value).toBe(false);
  });

  it('settles where it is let go once the pointer has stopped, with nothing left to animate', async () => {
    const { spin, pickSlot, press } = await dial();
    spin.onPointerDown(press({ clientX: 100, timeStamp: 0 }));
    spin.onPointerMove(press({ clientX: 80, timeStamp: 10 }));
    spin.onPointerUp(press({ timeStamp: 500 }));
    expect(pickSlot).toHaveBeenLastCalledWith(7);
    expect(spin.isSettling.value).toBe(false);
  });
});

describe('useKeyboardInset', () => {
  /** A visual viewport, as a phone reports it with its keyboard up or down. */
  function stubViewport() {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0 });
    vi.stubGlobal('visualViewport', viewport);
    return viewport;
  }

  it('measures how far the keyboard reaches up the layout viewport, and stops when unmounted', () => {
    const viewport = stubViewport();
    const { result: inset, unmount } = mount(useKeyboardInset);
    expect(inset.value).toBe(0);

    viewport.height = window.innerHeight - 300;
    viewport.dispatchEvent(new Event('resize'));
    expect(inset.value).toBe(300);

    // iOS pans the visual viewport up as well, which leaves less of the keyboard below it.
    viewport.offsetTop = 100;
    viewport.dispatchEvent(new Event('scroll'));
    expect(inset.value).toBe(200);

    unmount();
    viewport.height = window.innerHeight;
    viewport.dispatchEvent(new Event('resize'));
    expect(inset.value).toBe(200);
  });

  it('stays at 0 where the browser has no visual viewport', () => {
    vi.stubGlobal('visualViewport', undefined);
    const { result: inset, unmount } = mount(useKeyboardInset);
    unmount();
    expect(inset.value).toBe(0);
  });
});
