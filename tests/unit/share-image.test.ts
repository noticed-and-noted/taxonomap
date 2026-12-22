// @vitest-environment jsdom
/** Making the share image: a still of the map, a GIF of Analyse's timeline, and runs that replace or outlive others. */
import type { FramingMap } from '~/lib/map/flatRender';
import type { TaxonInfo } from '~/stores/taxon';
import { memoryStorage } from './helpers/storage';
import { openAddress } from './helpers/stores';

const SWALLOW: TaxonInfo = { key: 5, scientificName: 'Hirundo rustica', commonName: 'barn swallow', rank: 'SPECIES' };

const gif = vi.hoisted(() => {
  const addFrame = vi.fn((_frame: ImageData) => {});
  return { addFrame, startGif: vi.fn(() => ({ addFrame, finish: () => new Blob(['gif'], { type: 'image/gif' }) })) };
});
vi.mock('~/lib/share/gif', () => ({ startGif: gif.startGif }));
vi.mock('~/lib/species/groups', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/species/groups')>()),
  photosForKeys: async () => ({ images: new Map(), names: new Map(), commonNames: new Map() }),
  photosForTaxon: async () => ({ images: new Map(), names: new Map(), commonNames: new Map() }),
}));

/** The renderer the composable makes for each image, swapped per test. */
const renderer = vi.hoisted(() => ({
  render: null as unknown as ReturnType<typeof vi.fn>,
  remove: null as unknown as ReturnType<typeof vi.fn>,
  framings: [] as unknown[],
}));
vi.mock('~/lib/map/flatRender', () => ({
  createFlatRenderer: (_MapClass: unknown, framing: unknown) => {
    renderer.framings.push(framing);
    return { render: renderer.render, gridLevel: () => 3, remove: renderer.remove };
  },
}));
vi.mock('~/stores/taxon', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/stores/taxon')>()),
  lookupTaxon: async () => SWALLOW,
}));

/** What the renderer gives back for any size: the drawing never looks at its pixels. */
const RENDERED = document.createElement('canvas');

/** The preview the image is framed by, showing the whole world; the renderer is mocked, so it never draws it. */
const FRAMING = { getCanvas: () => ({ clientWidth: 0 }), getZoom: () => 0 } as unknown as FramingMap;

/** The legend the image is drawn with, by grid level. */
const NO_LEGEND = vi.fn((_gridLevel: number) => null);

/** A 2D context that draws nothing and reads back blank pixels. */
const blankContext = () =>
  new Proxy(
    {
      measureText: (text: string) => ({ width: text.length }),
      getImageData: (_left: number, _top: number, width: number, height: number) => ({ width, height }),
    } as Record<string, unknown>,
    { get: (target, key: string) => (key in target ? target[key] : vi.fn()) },
  ) as unknown as CanvasRenderingContext2D;

const flush = () => new Promise((resolve) => setTimeout(resolve));

/** Fresh stores and the composable for a URL, with a map that captures at once. */
async function loadAt(search: string) {
  await openAddress(`/${search}`);
  const { effectScope } = await import('vue');
  const messages = await import('~/stores/map-messages');
  const capture = vi.fn(async (_size: { width: number; height: number }, _frame?: unknown) => RENDERED);
  const remove = vi.fn();
  renderer.render = capture;
  renderer.remove = remove;
  renderer.framings = [];
  messages.$shareSource.set({ MapClass: class {} as never, page: {} as never });
  const scope = effectScope();
  const { useShareImage } = await import('~/composables/useShareImage');
  const share = scope.run(() => useShareImage())!;
  return {
    scope,
    share,
    capture,
    remove,
    ...messages,
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/spread')),
    ...(await import('~/stores/share')),
  };
}

let objectUrls = 0;

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('Path2D', class {});
  Object.defineProperty(document, 'fonts', { value: { load: async () => [] }, configurable: true });
  URL.createObjectURL = vi.fn(() => `blob:${++objectUrls}`);
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => blankContext() as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
    done(new Blob(['png'], { type: 'image/png' })),
  );
  gif.startGif.mockClear();
  gif.addFrame.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useShareImage', () => {
  it('makes a PNG of the map outside Analyse', async () => {
    const { share, capture, remove, scope } = await loadAt('');
    expect(share.status.value).toBe('working');
    await share.make({
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(capture).toHaveBeenCalledWith({ width: 1080, height: 1080 }, expect.objectContaining({ kind: 'hexes' }));
    expect(renderer.framings).toEqual([FRAMING]);
    // The legend follows the image's own hexes, not the page's.
    expect(NO_LEGEND).toHaveBeenCalledWith(3);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(share.status.value).toBe('ready');
    expect(share.image.value).toMatchObject({
      fileName: 'taxonomap-all-recorded-life.png',
      title: 'All recorded life',
    });
    scope.stop();
  });

  it("titles the image as the viewer has it, the file still named after the map's own title", async () => {
    const { share } = await loadAt('');
    await share.make({
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
      title: 'My patch',
    });
    expect(share.image.value).toMatchObject({ fileName: 'taxonomap-all-recorded-life.png', title: 'My patch' });
  });

  it('writes a still in the chosen format, which names the file', async () => {
    const { share } = await loadAt('');
    await share.make({
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'jpg',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/jpeg');
    expect(share.image.value).toMatchObject({ fileName: 'taxonomap-all-recorded-life.jpg' });
  });

  it('loads the species panel before drawing, and fails when it cannot be loaded', async () => {
    const { share } = await loadAt('');
    const request = {
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    } as const;
    const loadPanel = vi.fn(async () => ({ species: [] }));
    await share.make({ ...request, loadPanel });
    expect(loadPanel).toHaveBeenCalledTimes(1);
    expect(share.status.value).toBe('ready');
    await share.make({ ...request, loadPanel: () => Promise.reject(new Error('down')) });
    expect(share.status.value).toBe('failed');
  });

  it('fails without a map to capture, or when the browser cannot draw or save the image', async () => {
    const { share, $shareSource, remove } = await loadAt('');
    const source = $shareSource.get();
    $shareSource.set(null);
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(share.status.value).toBe('failed');

    $shareSource.set(source);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(null);
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(share.status.value).toBe('failed');

    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((done) => done(null));
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(share.status.value).toBe('failed');
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it("makes a GIF of Migration's months at the card's speed, each frame its own month, the page's untouched", async () => {
    const { share, capture, $analyseMonth, $shareSpeed } = await loadAt('?analyse=1&ak=5&am=4');
    $shareSpeed.set('fast');
    const loadBars = vi.fn(async () => undefined);
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
      loadBars,
    });
    // The bars are counted for the framing before the frames are drawn.
    expect(loadBars).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledTimes(12);
    expect(capture.mock.calls[6]![1]).toMatchObject({ kind: 'hexes', tiles: { filter: { months: [7] } } });
    expect($analyseMonth.get()).toBe(4);
    expect(share.progress.value).toEqual({ done: 12, total: 12 });
    expect(gif.startGif).toHaveBeenCalledWith(500);
    expect(gif.addFrame).toHaveBeenCalledTimes(12);
    expect(gif.addFrame).toHaveBeenLastCalledWith({ width: 800, height: 450 });
    expect(share.image.value).toMatchObject({
      fileName: 'taxonomap-barn-swallow-migration.gif',
      title: 'Barn swallow',
    });
  });

  it("waits for Spread's whole-world picture, which sets its years, and its cells before stepping through them", async () => {
    const { share, capture, $spreadSummary, $loadedSpreadCells } = await loadAt(
      '?analyse=1&ak=5&av=spread&ayr=2001-2003',
    );
    const made = share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    await flush();
    expect(capture).not.toHaveBeenCalled();
    const cells = {
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    };
    $spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    await made;
    expect($loadedSpreadCells.get()).not.toBeNull();
    expect(capture).toHaveBeenCalledTimes(3);
    expect(share.status.value).toBe('ready');

    // Made again, the picture is already in: no waiting.
    capture.mockClear();
    await share.make({
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(capture).toHaveBeenCalledTimes(3);
  });

  it('drops a run a newer one replaced, whether it finishes, fails or is part-way through a GIF', async () => {
    const { share, capture, $analyseMonth } = await loadAt('?analyse=1&ak=5&am=4');
    let finishFirst: (map: HTMLCanvasElement) => void = () => {};
    capture.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    const first = share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    await flush();
    const second = share.make({
      shape: 'square',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    finishFirst(RENDERED);
    await Promise.all([first, second]);
    expect(share.status.value).toBe('ready');
    expect(share.progress.value).toEqual({ done: 12, total: 12 });
    expect($analyseMonth.get()).toBe(4);

    let failFirst: (error: Error) => void = () => {};
    capture.mockImplementationOnce(() => new Promise((_resolve, reject) => (failFirst = reject)));
    const failing = share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    await flush();
    const replacing = share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    failFirst(new Error('Too slow'));
    await Promise.all([failing, replacing]);
    expect(share.status.value).toBe('ready');
  });

  it('drops a still that a newer run replaced while it was being taken', async () => {
    const { share, capture } = await loadAt('');
    let finishFirst: (map: HTMLCanvasElement) => void = () => {};
    capture.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    const first = share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    await flush();
    const second = share.make({
      shape: 'portrait',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    await second;
    const shown = share.image.value;
    finishFirst(RENDERED);
    await first;
    expect(share.image.value).toBe(shown);
  });

  it('drops the image at once when the framing changes, so an old one is never saved', async () => {
    const { share } = await loadAt('');
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    const { url } = share.image.value!;
    share.clear();
    expect(share.status.value).toBe('working');
    expect(share.image.value).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
  });

  it("frees the last image's object URL when replaced, and the image's when the card closes", async () => {
    const { share, scope } = await loadAt('?analyse=1&ak=5');
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    const { url } = share.image.value!;
    await share.make({
      shape: 'landscape',
      framing: FRAMING,
      legendAt: NO_LEGEND,
      basemap: 'plain',
      resolution: 'standard',
      format: 'png',
      heldLevel: 3,
      themeName: 'dark',
      uiScale: 'medium',
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
    const latest = share.image.value!.url;
    scope.stop();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(latest);
  });
});
