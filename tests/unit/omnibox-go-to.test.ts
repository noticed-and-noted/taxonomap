// @vitest-environment jsdom
/** What the header search lists with nothing typed and ahead of its results, and the shortcut that opens it. */
import { createApp, effectScope, ref } from 'vue';
import type { OmniboxListOption } from '~/components/organisms/site/omniboxOptions';
import { useOmniboxGoTo, type OmniboxState } from '~/composables/useOmniboxGoTo';
import { useSearchShortcut } from '~/composables/useSearchShortcut';
import { choiceModifierKey, choiceNumber, isShortcut, modifierKey } from '~/lib/shortcut-keys';
import { rememberPlace, rememberTaxon } from '~/stores/recent-searches';
import { memoryStorage } from './helpers/storage';

const ROBIN = { key: 1, scientificName: 'Erithacus rubecula', rank: 'SPECIES', source: 'index' } as const;
const RESULT: OmniboxListOption = { kind: 'taxon', id: 'omni-taxon-1', hit: ROBIN };

const stubTouch = (isTouch: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: isTouch }));
const stubPlatform = (platform: string) => vi.stubGlobal('navigator', { platform });

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  stubTouch(false);
});
afterEach(() => vi.unstubAllGlobals());

describe('useOmniboxGoTo', () => {
  const scope = effectScope();
  afterAll(() => scope.stop());

  function setUp(state: Partial<OmniboxState> = {}) {
    const query = ref('');
    const goTo = scope.run(() =>
      useOmniboxGoTo({ query, isOpen: ref(true), inPlaces: ref(false), results: ref([]), page: 'map', ...state }),
    )!;
    const summary = () =>
      goTo.groups.value.map(({ label, start, options }) => [label, start, options.map((option) => option.id)]);
    return { query, summary, ...goTo };
  }

  it('lists every mode and page, then the recent searches, with nothing typed', () => {
    const { summary, groups } = setUp();
    const goIds = ['explore', 'near', 'richness', 'series', 'areas', 'tree'].map((id) => `omni-go-${id}`);
    expect(summary()).toEqual([['Go to', 0, goIds]]);
    rememberPlace({ name: 'Kenya', lng: 37.9, lat: 0.02 });
    rememberTaxon(ROBIN);
    expect(summary()[1]).toEqual(['Recent', goIds.length, ['omni-recent-0', 'omni-recent-1']]);
    expect(groups.value[1]!.options.map((option) => option.kind)).toEqual(['taxon', 'place']);
  });

  it('lists nothing while closed', () => {
    const { groups, isIdle } = setUp({ isOpen: ref(false) });
    expect(isIdle.value).toBe(false);
    expect(groups.value).toEqual([]);
  });

  it('puts matching modes and pages ahead of the results, which are labelled only then', () => {
    const { query, summary } = setUp({ results: ref([RESULT]) });
    query.value = 'robin';
    expect(summary()).toEqual([[undefined, 0, [RESULT.id]]]);
    query.value = 'tree';
    expect(summary()).toEqual([
      ['Modes and pages', 0, ['omni-go-tree']],
      ['Species and groups', 1, [RESULT.id]],
    ]);
  });

  it('lists only places in a place search', () => {
    const { query, summary } = setUp({ inPlaces: ref(true) });
    query.value = 'tree';
    expect(summary()).toEqual([]);
  });

  it('starts on the first row that goes somewhere new, or on none for touch', () => {
    expect(setUp().firstRow()).toBe(1);
    expect(setUp({ page: 'tree' }).firstRow()).toBe(0);
    stubTouch(true);
    const { query, firstRow } = setUp();
    expect(firstRow()).toBe(-1);
    query.value = 'robin';
    expect(firstRow()).toBe(0);
  });

  it('marks the page or mode you are on', () => {
    const currentOn = (page: OmniboxState['page']) =>
      setUp({ page })
        .groups.value[0]!.options.filter((option) => option.kind === 'destination' && option.isCurrent)
        .map((option) => option.id);
    expect(currentOn('map')).toEqual(['omni-go-explore']);
    expect(currentOn('tree')).toEqual(['omni-go-tree']);
    expect(currentOn('about')).toEqual([]);
  });
});

describe('the search shortcut', () => {
  const press = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { cancelable: true, ...init });

  it('takes Command on Apple devices and Control elsewhere, with nothing else held', () => {
    stubPlatform('MacIntel');
    expect(modifierKey()).toBe('⌘');
    expect(isShortcut(press({ key: 'k', metaKey: true }), 'k')).toBe(true);
    // Control K there cuts to the end of the line.
    expect(isShortcut(press({ key: 'k', ctrlKey: true }), 'k')).toBe(false);
    stubPlatform('Win32');
    expect(modifierKey()).toBe('Ctrl');
    expect(isShortcut(press({ key: 'K', ctrlKey: true }), 'k')).toBe(true);
    expect(isShortcut(press({ key: 'K', ctrlKey: true, shiftKey: true }), 'k')).toBe(false);
    expect(isShortcut(press({ key: 'k', ctrlKey: true, altKey: true }), 'k')).toBe(false);
    expect(isShortcut(press({ key: 'j', ctrlKey: true }), 'k')).toBe(false);
  });

  it('numbers choices with Option or Alt, by the key’s place', () => {
    stubPlatform('MacIntel');
    expect(choiceModifierKey()).toBe('⌥');
    stubPlatform('Win32');
    expect(choiceModifierKey()).toBe('Alt');
    // Option 2 types a symbol on a Mac.
    expect(choiceNumber(press({ key: '™', code: 'Digit2', altKey: true }))).toBe(2);
    expect(choiceNumber(press({ key: '3', code: 'Numpad3', altKey: true }))).toBe(3);
    expect(choiceNumber(press({ key: '0', code: 'Digit0', altKey: true }))).toBeNull();
    expect(choiceNumber(press({ key: '2', code: 'Digit2' }))).toBeNull();
    for (const held of ['metaKey', 'ctrlKey', 'shiftKey']) {
      expect(choiceNumber(press({ key: '2', code: 'Digit2', altKey: true, [held]: true }))).toBeNull();
    }
  });

  it.each([
    ['MacIntel', '⌘K', { metaKey: true }],
    ['Win32', 'Ctrl K', { ctrlKey: true }],
  ])('opens the search on %s, in place of the browser’s own, until unmounted', (platform, expectedHint, modifier) => {
    stubPlatform(platform);
    const openSearch = vi.fn();
    let readHint = () => '';
    const app = createApp({
      setup() {
        const hint = useSearchShortcut(openSearch);
        readHint = () => hint.value;
        return () => null;
      },
    });
    app.mount(document.createElement('div'));
    expect(readHint()).toBe(expectedHint);

    const shortcut = press({ key: 'k', ...modifier });
    document.dispatchEvent(press({ key: 'k' }));
    document.dispatchEvent(shortcut);
    expect(openSearch).toHaveBeenCalledTimes(1);
    expect(shortcut.defaultPrevented).toBe(true);

    app.unmount();
    document.dispatchEvent(press({ key: 'k', ...modifier }));
    expect(openSearch).toHaveBeenCalledTimes(1);
  });
});
