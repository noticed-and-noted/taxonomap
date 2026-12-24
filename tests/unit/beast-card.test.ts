// @vitest-environment jsdom
/** Birthday Beast's card: what is drawn on it, and the image made from it as the player's choices change. */
import { effectScope, nextTick, ref } from 'vue';
import { useBeastCard } from '~/composables/useBeastCard';
import { CARD_SIZE, drawBeastCard, photoCredit } from '~/lib/beast/card';
import type { Beast } from '~/lib/beast/draw';
import type { CardDetails } from '~/lib/beast/words';
import type { ShareTheme } from '~/lib/share/compose';

const share = vi.hoisted(() => ({ loadPhoto: vi.fn(), loadShareFonts: vi.fn(), encodeCanvas: vi.fn() }));
vi.mock('~/lib/share/topSpecies', async (original) => ({
  ...(await original<object>()),
  loadPhoto: share.loadPhoto,
}));
vi.mock('~/lib/share/compose', async (original) => ({
  ...(await original<object>()),
  loadShareFonts: share.loadShareFonts,
}));
vi.mock('~/lib/share/format', async (original) => ({
  ...(await original<object>()),
  encodeCanvas: share.encodeCanvas,
}));

const BEAST: Beast = {
  key: 1,
  name: 'Grey Heron',
  scientificName: 'Ardea cinerea',
  isScientific: false,
  kind: 'Bird',
  records: 12_300,
  rarity: 'Rare',
  peakMonth: 4,
  photo: { url: 'https://photos.example/1.jpg', licence: 'CC-BY', occurrenceKey: 7, datasetKey: 'dataset' },
  sighting: { year: 2021, distanceKm: 4, reach: 10 },
};
const DETAILS: CardDetails = { birthday: { month: 6, day: 14 }, place: { name: 'Cardiff', lat: 51.48, lng: -3.18 } };
const PHOTO = {
  element: { naturalWidth: 100, naturalHeight: 50 } as HTMLImageElement,
  licence: 'CC-BY',
  creator: 'Ann',
};

/** A 2D context that keeps the words written on it, each character a pixel wide. */
function fakeContext() {
  const texts: string[] = [];
  const calls = ['fillRect', 'drawImage', 'beginPath', 'roundRect', 'clip', 'fill', 'stroke', 'save', 'restore'];
  const drawing = Object.fromEntries([...calls, 'translate', 'scale'].map((name) => [name, vi.fn()]));
  const context = {
    ...drawing,
    measureText: (text: string) => ({ width: text.length }),
    fillText: (text: string) => texts.push(text),
  } as unknown as CanvasRenderingContext2D;
  return { context, texts };
}

beforeEach(() => vi.stubGlobal('Path2D', class {}));

describe('the card', () => {
  const lines = ['Really recorded on my birthday', 'Found within 10 km of my place'] as const;
  const draw = (species: Beast, photo: typeof PHOTO | null) => {
    const { context, texts } = fakeContext();
    drawBeastCard({ context, theme: {} as ShareTheme }, { species, photo, lines, address: 'site.test/beast' });
    return { context, texts };
  };

  it('has the photo with its credit, the names, the figures and where to play', () => {
    const { context, texts } = draw(BEAST, PHOTO);
    expect(context.drawImage).toHaveBeenCalledOnce();
    expect(texts).toEqual([
      'Birthday Beast',
      'Bird',
      'Photo © Ann · CC-BY · cropped',
      'Grey Heron',
      'Ardea cinerea',
      'Rarity',
      'Rare',
      'Records on GBIF',
      '12.3K',
      'Peak month',
      'April',
      ...lines,
      'What’s yours? site.test/beast',
      'Data: GBIF.org',
    ]);
  });

  it('writes a scientific name once, and no credit without a photo', () => {
    const { texts } = draw({ ...BEAST, name: 'Ardea cinerea', isScientific: true }, null);
    expect(texts.filter((text) => text === 'Ardea cinerea')).toHaveLength(1);
    expect(texts.some((text) => text.startsWith('Photo'))).toBe(false);
  });

  it('credits a photo whoever took it', () => {
    expect(photoCredit({ licence: 'CC0' })).toBe('Photo CC0 · cropped');
    expect(photoCredit({ creator: '© Ann', licence: 'CC-BY' })).toBe('Photo © Ann · CC-BY · cropped');
  });
});

describe('the card image', () => {
  let texts: string[] = [];
  let drawn: CanvasRenderingContext2D | null;

  beforeEach(() => {
    const fake = fakeContext();
    [drawn, texts] = [fake.context, fake.texts];
    HTMLCanvasElement.prototype.getContext = vi.fn(() => drawn) as never;
    URL.createObjectURL = vi.fn(() => 'blob:card');
    URL.revokeObjectURL = vi.fn();
    share.loadPhoto.mockResolvedValue(null);
    share.loadShareFonts.mockResolvedValue([]);
    share.encodeCanvas.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  });

  /** Runs the composable as a component would. */
  function setUp() {
    const details = ref<CardDetails | null>(null);
    const scope = effectScope();
    const card = scope.run(() =>
      useBeastCard(
        () => BEAST,
        () => details.value,
      ),
    )!;
    return { details, scope, card };
  }

  it('is made without the birthday or place until they are asked for', async () => {
    const { details, scope, card } = setUp();
    await vi.waitFor(() => expect(card.image.value).not.toBeNull());
    expect(card.image.value!.file.name).toBe('birthday-beast-grey-heron.png');
    expect(texts.join()).not.toMatch(/Cardiff|14 June/);
    expect(CARD_SIZE.height / CARD_SIZE.width).toBe(1.25);

    details.value = DETAILS;
    await nextTick();
    expect(card.image.value).toBeNull();
    await vi.waitFor(() => expect(card.image.value).not.toBeNull());
    expect(texts).toContain('14 June 2021, about 4 km from Cardiff');
    scope.stop();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('drops a card overtaken by a newer choice, whether it was made or failed', async () => {
    const finishers: ((blob: Blob) => void)[] = [];
    const failers: ((error: Error) => void)[] = [];
    share.encodeCanvas.mockImplementation(
      () => new Promise<Blob>((resolve, reject) => (finishers.push(resolve), failers.push(reject))),
    );
    const { details, scope, card } = setUp();
    await vi.waitFor(() => expect(finishers).toHaveLength(1));
    details.value = DETAILS;
    await vi.waitFor(() => expect(finishers).toHaveLength(2));
    details.value = null;
    await vi.waitFor(() => expect(finishers).toHaveLength(3));
    finishers[0]!(new Blob());
    failers[1]!(new Error('too late'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(card.image.value).toBeNull();
    expect(card.hasFailed.value).toBe(false);
    finishers[2]!(new Blob());
    await vi.waitFor(() => expect(card.image.value).not.toBeNull());
    scope.stop();
  });

  it('says so when the browser cannot draw', async () => {
    drawn = null;
    const { scope, card } = setUp();
    await vi.waitFor(() => expect(card.hasFailed.value).toBe(true));
    expect(card.image.value).toBeNull();
    scope.stop();
  });
});
