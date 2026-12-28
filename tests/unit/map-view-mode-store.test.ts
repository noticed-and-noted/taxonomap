// @vitest-environment jsdom
/** Fullscreen and the map on its own: following the browser, and the map's keys. */
import {
  $isFullscreen,
  $isMapOnly,
  canGoFullscreen,
  followFullscreen,
  pressViewKey,
  toggleFullscreen,
} from '~/stores/map-view-mode';

/** A stand-in for the browser's fullscreen, which jsdom has none of. */
function stubFullscreen(isAllowed = true) {
  let filling: Element | null = null;
  const change = (element: Element | null) => {
    if (!isAllowed) return Promise.reject(new TypeError('not allowed'));
    filling = element;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => filling });
  document.exitFullscreen = () => change(null);
  document.documentElement.requestFullscreen = () => change(document.documentElement);
}

const press = (key: string, modifiers: KeyboardEventInit = {}) =>
  pressViewKey(new KeyboardEvent('keydown', { key, ...modifiers }));

it('leaves fullscreen alone where the browser has none', () => {
  expect(canGoFullscreen()).toBe(false);
  expect(press('f')).toBe(false);
});

it('fills the screen and leaves it, until it stops following', async () => {
  stubFullscreen();
  const stop = followFullscreen();
  expect($isFullscreen.get()).toBe(false);
  await toggleFullscreen();
  expect($isFullscreen.get()).toBe(true);
  expect(press('F')).toBe(true);
  expect($isFullscreen.get()).toBe(false);
  stop();
  await toggleFullscreen();
  expect($isFullscreen.get()).toBe(false);
});

it('stays as it is when the browser says no', async () => {
  stubFullscreen(false);
  const stop = followFullscreen();
  await toggleFullscreen();
  expect($isFullscreen.get()).toBe(false);
  stop();
});

it('hides the controls and shows them on H, but not with a modifier or another key', () => {
  expect(press('h')).toBe(true);
  expect($isMapOnly.get()).toBe(true);
  expect(press('H')).toBe(true);
  expect($isMapOnly.get()).toBe(false);
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) expect(press('h', { [modifier]: true })).toBe(false);
  expect(press('x')).toBe(false);
  expect($isMapOnly.get()).toBe(false);
});
