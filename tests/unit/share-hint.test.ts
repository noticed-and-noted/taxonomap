// @vitest-environment jsdom
/** The share button's hint: when it shows, what it shows in each view and theme, and how it stays away once closed. */
import { setTheme } from '~/lib/theme';
import { memoryStorage } from './helpers/storage';

const HINT_DELAY_MS = 20_000;
const reduceMotion = { matches: false };

/** Fresh stores for a URL, as a page load would give. */
async function loadAt(search: string) {
  vi.resetModules();
  history.replaceState(null, '', `/${search}`);
  return {
    ...(await import('~/stores/share-hint')),
    ...(await import('~/stores/share')),
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/onboarding')),
  };
}

/** Loads a URL, starts the hint and waits it out. */
async function hintAt(search: string) {
  const stores = await loadAt(search);
  const stop = stores.startShareHint();
  vi.advanceTimersByTime(HINT_DELAY_MS);
  return { ...stores, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', memoryStorage());
  reduceMotion.matches = false;
  vi.stubGlobal('matchMedia', () => reduceMotion);
  setTheme('dark');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('startShareHint', () => {
  it('waits for a tour to close, then counts its twenty seconds from there', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    stores.$tourOpen.set(true);
    const stop = stores.startShareHint();
    vi.advanceTimersByTime(HINT_DELAY_MS);
    expect(stores.$shareHint.get()).toBeNull();
    stores.$tourOpen.set(false);
    vi.advanceTimersByTime(HINT_DELAY_MS - 1);
    expect(stores.$shareHint.get()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(stores.$shareHint.get()?.text).toBe('Generate a GIF');
    stop();
  });

  it('shows the GIF hint after twenty seconds of Analyse with a species', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    const stop = stores.startShareHint();
    vi.advanceTimersByTime(HINT_DELAY_MS - 1);
    expect(stores.$shareHint.get()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(stores.$shareHint.get()).toMatchObject({
      text: 'Generate a GIF',
      preview: { src: '/images/gif-preview-dark.gif' },
    });
    stop();
  });

  it.each([
    ['', '/images/image-preview-explore-dark.jpg'],
    ['?near=1&at=51.507,-0.128', '/images/image-preview-near-dark.jpg'],
  ])('shows the image hint at "%s"', async (search, src) => {
    const { $shareHint, stop } = await hintAt(search);
    expect($shareHint.get()).toMatchObject({ text: 'Generate an image', preview: { src } });
    stop();
  });

  it.each(['?analyse=1', '?near=1'])('never shows at "%s", where there is nothing to share yet', async (search) => {
    const { $shareHint, stop } = await hintAt(search);
    expect($shareHint.get()).toBeNull();
    stop();
  });

  it('shows a still of the GIF to viewers who reduce motion', async () => {
    reduceMotion.matches = true;
    const { $shareHint, stop } = await hintAt('?analyse=1&ak=5');
    expect($shareHint.get()?.preview?.src).toBe('/images/gif-preview-dark-still.jpg');
    stop();
  });

  it('shows the paper sample on the light theme, and swaps it when the theme changes', async () => {
    setTheme('light');
    const { $shareHint, stop } = await hintAt('?analyse=1&ak=5');
    expect($shareHint.get()?.preview?.src).toBe('/images/gif-preview-light.gif');
    setTheme('dark');
    expect($shareHint.get()?.preview?.src).toBe('/images/gif-preview-dark.gif');
    stop();
  });

  it('takes it away for good once the card opens', async () => {
    const stores = await hintAt('?analyse=1&ak=5');
    stores.$shareOpen.set(true);
    expect(stores.$shareHint.get()).toBeNull();
    stores.$shareOpen.set(false);
    stores.$analyseTaxon.set(null);
    stores.$analyseTaxon.set(6);
    vi.advanceTimersByTime(HINT_DELAY_MS);
    expect(stores.$shareHint.get()).toBeNull();
    stores.stop();
  });

  it('shows as on a first visit when storage is unavailable', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    const stores = await hintAt('?analyse=1&ak=5');
    expect(stores.$shareHint.get()).not.toBeNull();
    stores.stop();
  });

  it('stays away on later visits once closed, for that kind only', async () => {
    const firstVisit = await hintAt('?analyse=1&ak=5');
    firstVisit.closeShareHint();
    firstVisit.stop();
    const laterVisit = await hintAt('?analyse=1&ak=5');
    expect(laterVisit.$shareHint.get()).toBeNull();
    laterVisit.$analyseMode.set(false);
    vi.advanceTimersByTime(HINT_DELAY_MS);
    expect(laterVisit.$shareHint.get()?.text).toBe('Generate an image');
    laterVisit.stop();
  });

  it('shows each hint when storage is blocked, and closing it then lasts for this page only', async () => {
    const blocked = () => {
      throw new DOMException('Storage is blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { ...memoryStorage(), getItem: blocked, setItem: blocked });
    const { $shareHint, closeShareHint, $analyseTaxon, stop } = await hintAt('?analyse=1&ak=5');
    expect($shareHint.get()?.text).toBe('Generate a GIF');
    closeShareHint();
    $analyseTaxon.set(6);
    vi.advanceTimersByTime(HINT_DELAY_MS);
    expect($shareHint.get()).toBeNull();
    stop();
  });

  it('remembers nothing when closed with nothing to share, and ignores a theme change with no hint showing', async () => {
    const { $shareHint, closeShareHint, HINT_CLOSED_KEYS, stop } = await hintAt('?analyse=1');
    closeShareHint();
    expect(Object.values(HINT_CLOSED_KEYS).map((key) => localStorage.getItem(key))).toEqual([null, null]);
    setTheme('light');
    expect($shareHint.get()).toBeNull();
    stop();
  });
});
