// @vitest-environment jsdom
/** Dots' look: remembered, and put right when what was saved can't be used. */
import { memoryStorage } from './helpers/storage';

async function store() {
  vi.resetModules();
  return import('~/stores/dot-look');
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

it('starts in HDR with a tenth of the bloom, and remembers changes', async () => {
  const { $dotLook, setDotLook } = await store();
  const usual = { isHdr: true, bloom: 0.1, brightness: 1, hasNames: true };
  expect($dotLook.get()).toEqual(usual);
  setDotLook({ hasNames: false, brightness: 2 });
  expect((await store()).$dotLook.get()).toEqual({ ...usual, hasNames: false, brightness: 2 });
});

it('leaves out what it can’t use', async () => {
  const { DEFAULT_DOT_LOOK, DOT_LOOK_KEY } = await store();
  const saved = { isHdr: 'yes', brightness: 900, bloom: '1', hasNames: false, other: true };
  for (const [text, expected] of [
    [JSON.stringify(saved), { ...DEFAULT_DOT_LOOK, hasNames: false }],
    ['null', DEFAULT_DOT_LOOK],
    ['{', DEFAULT_DOT_LOOK],
  ] as const) {
    localStorage.setItem(DOT_LOOK_KEY, text);
    expect((await store()).$dotLook.get()).toEqual(expected);
  }
});

it('keeps the choice for the visit where storage is blocked', async () => {
  const { $dotLook, setDotLook } = await store();
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  setDotLook({ bloom: 0 });
  expect($dotLook.get().bloom).toBe(0);
});
