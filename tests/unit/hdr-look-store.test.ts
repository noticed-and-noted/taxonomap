// @vitest-environment jsdom
/** The HDR mode's look: remembered, and put right when what was saved can't be used. */
import { memoryStorage } from './helpers/storage';

async function store() {
  vi.resetModules();
  return import('~/stores/hdr-look');
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

it('starts as usual and remembers changes', async () => {
  const { $hdrLook, DEFAULT_HDR_LOOK, setHdrLook } = await store();
  expect($hdrLook.get()).toEqual(DEFAULT_HDR_LOOK);
  setHdrLook({ hasFlares: true, strength: 2 });
  expect((await store()).$hdrLook.get()).toEqual({ ...DEFAULT_HDR_LOOK, hasFlares: true, strength: 2 });
});

it('leaves out what it can’t use', async () => {
  const { DEFAULT_HDR_LOOK, HDR_LOOK_KEY } = await store();
  const saved = { hasBloom: 'yes', strength: 900, spread: '1', hasHeat: false, other: true };
  for (const [text, expected] of [
    [JSON.stringify(saved), { ...DEFAULT_HDR_LOOK, hasHeat: false }],
    ['null', DEFAULT_HDR_LOOK],
    ['{', DEFAULT_HDR_LOOK],
  ] as const) {
    localStorage.setItem(HDR_LOOK_KEY, text);
    expect((await store()).$hdrLook.get()).toEqual(expected);
  }
});

it('keeps the choice for the visit where storage is blocked', async () => {
  const { $hdrLook, setHdrLook } = await store();
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  setHdrLook({ hasBloom: false });
  expect($hdrLook.get().hasBloom).toBe(false);
});
