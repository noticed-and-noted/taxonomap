// @vitest-environment jsdom
/** The share image: its sizes, the theme it reads, and what it draws where. */
import {
  drawCaption,
  drawShareImage,
  loadShareFonts,
  readShareTheme,
  clampCustomSide,
  CUSTOM_SIDE,
  resizedCustom,
  imageSize,
  scaledSize,
  SHARE_SHAPES,
  coveredByCaption,
  shownBesideSpecies,
  type ImageSize,
  type ShareCaption,
  type ShareTheme,
} from '~/lib/share/compose';
import { draggedFocus, LOADING_SPECIES } from '~/lib/share/speciesPanel';

const THEME: ShareTheme = {
  bg: 'bg',
  surface: 'surface',
  border: 'border',
  text: 'text',
  muted: 'muted',
  subtle: 'subtle',
  accent: 'accent',
  leaf: 'leaf',
  bar: 'bar',
  barBefore: 'barBefore',
  barNew: 'barNew',
  sans: 'Sans',
  serif: 'Serif',
};

const CAPTION: ShareCaption = {
  title: 'Barn swallow',
  scientificName: 'Hirundo rustica',
  subtitle: 'Migration · 2000–2025',
  legend: { title: 'Records per cell', colours: ['one', 'two', 'three'], labels: ['1', '100K', '1B'] },
  credit: 'Map © OpenStreetMap',
};

interface DrawnText {
  text: string;
  font: string;
  left: number;
}

/** The size in px a canvas font string sets. */
const fontPx = (font: string) => Number(/([\d.]+)px/.exec(font)![1]);

/** A 2D context that records what is drawn, each character `charWidth` px wide. */
function fakeContext(charWidth = 1) {
  const texts: DrawnText[] = [];
  const context = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    strokeText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    measureText: (text: string) => ({ width: text.length * charWidth }),
    fillText(text: string, left: number) {
      texts.push({ text, font: context.font, left });
    },
  };
  return { context, texts, drawn: context as unknown as CanvasRenderingContext2D };
}

/** The rendered map: its pixels don't matter to the drawing. */
const MAP = {} as CanvasImageSource;

const LANDSCAPE = SHARE_SHAPES.landscape;

beforeEach(() => vi.stubGlobal('Path2D', class {}));
afterEach(() => vi.unstubAllGlobals());

describe('imageSize', () => {
  it("makes a still at its shape's size or twice that, and a GIF smaller", () => {
    expect(imageSize('landscape', 'standard', false)).toEqual({ width: 1200, height: 675 });
    expect(imageSize('portrait', 'high', false)).toEqual({ width: 2160, height: 2700 });
    expect(imageSize('landscape', 'standard', true)).toEqual({ width: 800, height: 450 });
    expect(imageSize('portrait', 'high', true)).toEqual({ width: 960, height: 1200 });
  });

  it('makes a custom size as it is, still or GIF alike', () => {
    expect(imageSize('landscape', { width: 1600, height: 900 }, false)).toEqual({ width: 1600, height: 900 });
    expect(imageSize('portrait', { width: 2000, height: 500 }, true)).toEqual({ width: 2000, height: 500 });
  });

  it('keeps a typed custom side to the range', () => {
    expect(clampCustomSide(10, 900)).toBe(CUSTOM_SIDE.min);
    expect(clampCustomSide(99999, 900)).toBe(CUSTOM_SIDE.max);
    expect(clampCustomSide(1234.6, 900)).toBe(1235);
    expect(clampCustomSide(Number.NaN, 900)).toBe(900);
  });

  it('keeps the custom ratio as one side is typed only while linked', () => {
    const current = { width: 1600, height: 800 };
    expect(resizedCustom(current, { width: 1000 }, true)).toEqual({ width: 1000, height: 500 });
    expect(resizedCustom(current, { height: 1000 }, true)).toEqual({ width: 2000, height: 1000 });
    expect(resizedCustom(current, { width: 1000 }, false)).toEqual({ width: 1000, height: 800 });
  });
});

describe('scaledSize', () => {
  it('shrinks a size so its longer side fits, keeping its shape', () => {
    expect(scaledSize({ width: 1200, height: 630 }, 800)).toEqual({ width: 800, height: 420 });
    expect(scaledSize({ width: 1080, height: 1350 }, 800)).toEqual({ width: 640, height: 800 });
  });
});

describe('loadShareFonts', () => {
  it("loads the caption's serif and sans faces before it is drawn", async () => {
    const load = vi.fn(async (_face: string) => []);
    Object.defineProperty(document, 'fonts', { value: { load }, configurable: true });
    await loadShareFonts(THEME);
    expect(load.mock.calls.map(([face]) => face)).toEqual([
      '600 16px Serif',
      'italic 16px Serif',
      '16px Sans',
      '500 16px Sans',
    ]);
  });
});

describe('readShareTheme', () => {
  it("reads a theme's colours and fonts from its tokens", () => {
    document.documentElement.style.setProperty('--accent', ' #e89141 ');
    document.documentElement.style.setProperty('--font-serif', 'Source Serif');
    const theme = readShareTheme('dark');
    expect(theme.accent).toBe('#e89141');
    expect(theme.serif).toBe('Source Serif');
    expect(theme.leaf).toBe('');
  });
});

describe('drawShareImage', () => {
  it('fills the image with the map, then the header as a rounded card in the page colour', () => {
    const { context, drawn } = fakeContext();
    const fills: string[] = [];
    context.fill.mockImplementation(() => fills.push(context.fillStyle));
    drawShareImage(drawn, MAP, CAPTION, THEME, LANDSCAPE);
    expect(context.drawImage).toHaveBeenCalledWith(MAP, 0, 0, 1200, 675);
    // The header's card, 1.4 units off the image's edges, its corners rounded 0.8 units; landscape has no foot.
    const [left, top, width, height, radius] = context.roundRect.mock.calls[0]!;
    [16.8, 16.8, 97.2, 9.6].forEach((expected, index) =>
      expect([left, top, height, radius][index]).toBeCloseTo(expected),
    );
    // It shrinks to its words, short of the image's full width less its gaps.
    expect(width).toBeLessThan(1166.4);
    expect(context.roundRect).toHaveBeenCalledTimes(1);
    expect(fills[0]).toBe('bg');
    expect(context.stroke).toHaveBeenCalled();
  });

  it('writes the legend on the map, outlined, then the title, the scientific name in italic, the details and the credits', () => {
    const { context, texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, CAPTION, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toEqual([
      'Records per cell',
      '1',
      '1B',
      'Barn swallow',
      'Hirundo rustica',
      ' · Migration · 2000–2025',
      'GBIF.org · Map © OpenStreetMap',
    ]);
    expect(texts.find((drawnText) => drawnText.text === 'Hirundo rustica')!.font).toMatch(/^italic .*Serif$/);
    expect(texts.find((drawnText) => drawnText.text === 'Barn swallow')!.font).toMatch(/^600 /);
    expect(context.strokeText).toHaveBeenCalledWith('Records per cell', 30, expect.any(Number));
  });

  it('says where the title is, in hundredths of the width, for the field the preview lays over it', () => {
    const { drawn } = fakeContext(10);
    const box = drawCaption(drawn, { ...CAPTION, scientificName: undefined, subtitle: '' }, THEME, LANDSCAPE).title!;
    expect(box.textSize).toBeCloseTo(2.1);
    // Past the mark at the left (the card's gap, the inset, the mark and a gap), less the field's own padding.
    const markWidth = (4.6 * 12 * 110) / 129;
    expect(box.left).toBeCloseTo(((16.8 + 30 + markWidth + 24 - 7.2) * 100) / 1200);
    // To the right inset inside the card, which shrinks to the title, so further in than the image's own edge.
    expect(box.right).toBeGreaterThan(3.9);
  });

  it('scales what is drawn with the UI scale', () => {
    const { texts, drawn } = fakeContext();
    const box = drawCaption(drawn, { ...CAPTION, uiScale: 'large' }, THEME, LANDSCAPE).title;
    expect(fontPx(texts.find(({ text }) => text === 'Barn swallow')!.font)).toBeCloseTo(30.24);
    expect(box!.textSize).toBeCloseTo(2.52);
  });

  it("labels every other colour of the ramp, and words at the bar's two ends", () => {
    const { texts, drawn } = fakeContext();
    const labels = ['1', '2', '3', '4', '5', '6', '7'];
    const legend = { title: 'Records per cell', colours: labels, labels };
    drawShareImage(drawn, MAP, { ...CAPTION, legend }, THEME, LANDSCAPE);
    // A 228 px bar of seven colours, from the 30 px inset; the fake measures a character as 1 px.
    const numbers = texts.filter((drawnText) => labels.includes(drawnText.text));
    expect(numbers.map((drawnText) => drawnText.text)).toEqual(['1', '3', '5', '7']);
    expect(numbers.map((drawnText) => drawnText.left)).toEqual(
      [0, 1, 2, 3].map((index) => expect.closeTo(30 + index * (1 + (228 - 4) / 3))),
    );
    const words = { title: 'Cells', colours: ['a', 'b'], labels: ['Before', 'New'], hasEndLabels: true };
    drawShareImage(drawn, MAP, { ...CAPTION, legend: words }, THEME, LANDSCAPE);
    expect(texts.find((drawnText) => drawnText.text === 'New')!.left).toBeCloseTo(30 + 228 - 3);
  });

  it('writes a lone legend label at the bar’s left', () => {
    const { texts, drawn } = fakeContext();
    const legend = { title: 'Records', colours: ['a'], labels: ['1'] };
    drawShareImage(drawn, MAP, { ...CAPTION, legend }, THEME, LANDSCAPE);
    expect(texts.find(({ text }) => text === '1')!.left).toBeCloseTo(30);
  });

  it('writes a scientific-name title in italic, with no details, legend or basemap credit', () => {
    const { texts, drawn } = fakeContext();
    const caption: ShareCaption = {
      title: 'Hirundo rustica',
      italicTitle: true,
      subtitle: '',
      legend: null,
      credit: '',
    };
    drawShareImage(drawn, MAP, caption, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toEqual(['Hirundo rustica', 'GBIF.org']);
    expect(texts[0]!.font).toMatch(/^italic 600 /);
  });

  it('writes the details alone when there is no scientific name', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, scientificName: undefined }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContain('Migration · 2000–2025');
  });

  it('shrinks a long title to fit, down to 60% of its size, then cuts it short with an ellipsis', () => {
    // Each character 0.6 of its font size wide, as the real fonts' widths follow their size.
    const { context, texts, drawn } = fakeContext();
    context.measureText = (text: string) => ({ width: text.length * fontPx(context.font) * 0.6 });
    const titleOf = (title: string) => {
      texts.length = 0;
      drawShareImage(drawn, MAP, { ...CAPTION, title }, THEME, LANDSCAPE);
      return texts.find((drawnText) => drawnText.text.startsWith('A '))!;
    };
    // The title gets the card from past the mark to the right inset.
    const room = 1153.2 - (46.8 + (4.6 * 12 * 110) / 129 + 24);
    expect(fontPx(titleOf('A short name').font)).toBeCloseTo(25.2);
    const longerTitle = 'A name of some seventy-odd characters or so, long enough to shrink to fit it';
    const longer = titleOf(longerTitle);
    expect(longer.text).toBe(longerTitle);
    expect(fontPx(longer.font)).toBeCloseTo((25.2 * room) / (longerTitle.length * 15.12));
    const longest = titleOf(
      'A name far too long to fit even at sixty per cent of its size, so it is cut short at the end, however much room the header has',
    );
    expect(longest.text).toMatch(/…$/);
    expect(fontPx(longest.font)).toBeCloseTo(15.12);
  });

  it('cuts credits that do not fit beside the legend short', () => {
    const { texts, drawn } = fakeContext(20);
    const credit = 'Map © OpenStreetMap contributors, OpenFreeMap';
    drawShareImage(drawn, MAP, { ...CAPTION, credit }, THEME, SHARE_SHAPES.square);
    expect(texts.at(-1)!.text).toMatch(/^GBIF\.org · .*…$/);
  });

  it("keys a Spread frame's year in the legend, as the map's legend dock does", () => {
    const { context, texts, drawn } = fakeContext();
    const timeline = { bars: [{ value: 40, fresh: 10 }], current: 0, isStacked: true, isYearOnly: false };
    drawShareImage(drawn, MAP, { ...CAPTION, timeline, stepLabel: '2003' }, THEME, LANDSCAPE);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual(expect.arrayContaining(['Cells in 2003', '~10 new', '~40 in all']));
    // The bar splits to scale: a quarter new.
    const [newSwatch, beforeSwatch] = context.fillRect.mock.calls.slice(-2);
    expect(newSwatch![2] * 3).toBeCloseTo(beforeSwatch![2]);
    // While the cells are counted, a grey bar holds the legend's place.
    texts.length = 0;
    const loading = { ...CAPTION, timeline: { ...timeline, isLoading: true }, stepLabel: '2003' };
    drawShareImage(drawn, MAP, loading, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContain('Cells in 2003');
    expect(texts.map((drawnText) => drawnText.text).join()).not.toContain('new');
    // Without a step (or with no legend), the legend is as given.
    texts.length = 0;
    drawShareImage(drawn, MAP, { ...CAPTION, timeline }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContain('Records per cell');
  });
});

describe("Analyse's species and timeline", () => {
  const element = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
  const featured = {
    name: 'Barn swallow',
    isScientific: false,
    scientificName: 'Hirundo rustica',
    photo: { element, licence: 'CC-BY', creator: 'Sam' },
    details: [{ label: 'Years', value: '2001–2010' }],
  };
  const bars = [
    { value: 4, fresh: 1, label: '2001' },
    { value: 8, fresh: 3 },
    { value: 2, fresh: 2, label: '2003' },
  ];

  it('leads the header with the species, its photo credited on the map, and offers no title to edit', () => {
    const { texts, drawn } = fakeContext();
    const caption = { ...CAPTION, subtitle: '', featured, stepLabel: 'April', stepValue: '12% of bird records' };
    expect(drawCaption(drawn, caption, THEME, SHARE_SHAPES.square)).toEqual({ title: null, recordPhoto: null });
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual(
      expect.arrayContaining(['Barn swallow', 'Hirundo rustica', ' · 2001–2010', 'April', '12% of bird records']),
    );
    expect(written).toContain('© Sam · CC-BY');
    expect(written).not.toContain('Years');
    expect(texts.find((drawnText) => drawnText.text === 'April')!.font).toMatch(/^600 .*px Serif$/);
  });

  it("draws the timeline's bars in the foot, the frame's step in accent", () => {
    const { context, texts, drawn } = fakeContext();
    const fills: string[] = [];
    context.fillRect.mockImplementation(() => fills.push(context.fillStyle));
    const drawFoot = (timeline: ShareCaption['timeline'], size: ImageSize = SHARE_SHAPES.square) => {
      fills.length = 0;
      drawCaption(drawn, { ...CAPTION, subtitle: '', featured, timeline }, THEME, size);
      return fills.filter((fill) => fill.startsWith('bar') || fill === 'accent');
    };
    expect(drawFoot({ bars, current: 1, isStacked: false, isYearOnly: false })).toEqual(['bar', 'accent', 'bar']);
    expect(drawFoot({ bars, current: 1, isStacked: false, isYearOnly: false }, LANDSCAPE)).toEqual([
      'bar',
      'accent',
      'bar',
    ]);
    // Spread by first record stacks each year's new cells on those recorded before.
    expect(drawFoot({ bars, current: 2, isStacked: true, isYearOnly: false })).toEqual([
      'barBefore',
      'barNew',
      'barBefore',
      'barNew',
      'accent',
    ]);
    // The bars have no words under them.
    expect(texts.map((drawnText) => drawnText.text)).not.toContain('2001');
    // While they are counted, still skeleton bars hold their place, with no step picked out.
    expect(drawFoot({ bars, current: 1, isStacked: false, isYearOnly: false, isLoading: true })).toEqual([]);
    expect(fills.filter((fill) => fill === 'border').length).toBeGreaterThanOrEqual(bars.length);
    // With nothing in view, a line says so in place of the bars.
    texts.length = 0;
    const empty = bars.map((bar) => ({ ...bar, value: 0, fresh: 0 }));
    expect(drawFoot({ bars: empty, current: 1, isStacked: false, isYearOnly: false })).toEqual([]);
    expect(texts.map((drawnText) => drawnText.text)).toContain('No records in view');
    drawFoot({ bars: empty, current: 1, isStacked: true, isYearOnly: false });
    expect(texts.map((drawnText) => drawnText.text)).toContain('No cells in view');
    expect(drawFoot({ bars: [], current: 0, isStacked: false, isYearOnly: false })).toEqual([]);
  });

  it("scales a heat map's shares of the group's records, all under 1, to the chart's height", () => {
    const { context, drawn } = fakeContext();
    const heightsOf = (scale: number) => {
      context.fillRect.mockClear();
      const shares = [0.001, 0.003].map((value) => ({ value: value * scale, fresh: 0 }));
      const timeline = { bars: shares, current: 0, isStacked: false, isYearOnly: false };
      drawCaption(drawn, { ...CAPTION, subtitle: '', featured, timeline }, THEME, SHARE_SHAPES.square);
      return context.fillRect.mock.calls.slice(-2).map(([, , , height]) => height as number);
    };
    expect(heightsOf(1)).toEqual(heightsOf(1000));
  });
});

describe('the foot', () => {
  const element = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
  const SPECIES = ['Great tit', 'Blackbird', 'Blue tit', 'Robin', 'Parus major'].map((name, index) => ({
    name,
    isScientific: index === 4,
    records: 1000,
    photo: index === 3 ? null : { element, licence: 'CC-BY', creator: index === 2 ? undefined : 'Sam' },
  }));

  it('stands down the right in landscape and along the bottom otherwise', () => {
    expect(shownBesideSpecies(SHARE_SHAPES.landscape, 'medium').across).toBeCloseTo(0.7);
    // Square: the species side by side, 25 units.
    expect(shownBesideSpecies(SHARE_SHAPES.square, 'medium').down).toBeCloseTo(0.75);
    // Analyse's timeline is a little shorter.
    const featured = { name: 'Barn swallow', isScientific: false, photo: null, details: [] };
    expect(shownBesideSpecies(SHARE_SHAPES.square, 'medium', { featured }).down).toBeCloseTo(0.88);
    // Portrait gives it a quarter more, as it is a quarter taller: the same share of its height.
    expect(shownBesideSpecies(SHARE_SHAPES.portrait, 'medium', { featured }).down).toBeCloseTo(0.88);
    // A record's foot is as tall as its details need, stacked one to a row.
    const detail = { label: 'Date', value: '1st of Jan 2026' };
    const oneDetail = shownBesideSpecies(SHARE_SHAPES.square, 'medium', { record: { ...featured, details: [detail] } });
    const sixDetails = shownBesideSpecies(SHARE_SHAPES.square, 'medium', {
      record: { ...featured, details: Array(6).fill(detail) },
    });
    expect(oneDetail.down).toBeCloseTo(0.9);
    expect(sixDetails.down).toBeCloseTo(0.67);
  });

  it('says what the bands cover at each edge, leaving out the legend only where that would leave too little map', () => {
    const portrait = coveredByCaption(SHARE_SHAPES.portrait, 'medium', true);
    // The header, then the species side by side with the legend above them.
    expect(portrait.top).toBeCloseTo(12);
    expect(portrait.bottom).toBeCloseTo(33.72);
    expect(coveredByCaption(SHARE_SHAPES.portrait, 'medium', false).bottom).toBeCloseTo(8.72);
    expect(coveredByCaption(SHARE_SHAPES.landscape, 'medium', true)).toMatchObject({ right: 30 });
    expect(coveredByCaption(SHARE_SHAPES.landscape, 'medium', false)).toMatchObject({ right: 0, left: 0 });
    expect(coveredByCaption(SHARE_SHAPES.square, 'large', true).bottom).toBeCloseTo(40.464);
    // A short, wide image leaves too little map to keep the legend clear of too.
    expect(coveredByCaption({ width: 1200, height: 400 }, 'medium', false).bottom).toBe(0);
    // Landscape's legend, 1.2 times as large.
    expect(coveredByCaption(SHARE_SHAPES.landscape, 'large', true).bottom).toBeCloseTo(7.944);
  });

  it('puts a lone species in the header, with no foot', () => {
    const { texts, drawn } = fakeContext();
    drawCaption(drawn, { ...CAPTION, species: SPECIES.slice(0, 1), isLoneSpecies: true }, THEME, SHARE_SHAPES.square);
    expect(texts.map(({ text }) => text)).toEqual(expect.arrayContaining(['Barn swallow', '© Sam · CC-BY']));
    expect(texts.map(({ text }) => text)).not.toContain('Great tit');
    expect(shownBesideSpecies(SHARE_SHAPES.landscape, 'medium', { isLoneSpecies: true }).across).toBe(1);
    expect(coveredByCaption(SHARE_SHAPES.square, 'medium', true, true).bottom).toBeCloseTo(8.72);
  });

  it("holds a lone species' photo place in the header while it loads, with no credit", () => {
    const { context, texts, drawn } = fakeContext();
    drawCaption(drawn, { ...CAPTION, species: LOADING_SPECIES, isLoneSpecies: true }, THEME, SHARE_SHAPES.square);
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(texts.map(({ text }) => text)).not.toContain('© Sam · CC-BY');
  });

  it('lists the species unnumbered, credits each photo, and shows initials where there is none', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, species: SPECIES }, THEME, LANDSCAPE);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written.filter((text) => text === '© Sam · CC-BY')).toHaveLength(3);
    expect(written).toEqual(expect.arrayContaining(['CC-BY', 'R']));
    expect(written).not.toContain('1 ');
    expect(texts.find((drawnText) => drawnText.text === 'Parus major')!.font).toMatch(/^italic/);
  });

  it('counts a single record in the singular', () => {
    const { texts, drawn } = fakeContext();
    const species = [{ ...SPECIES[0]!, records: 1 }];
    drawCaption(drawn, { ...CAPTION, species }, THEME, SHARE_SHAPES.square);
    expect(texts.map(({ text }) => text)).toContain('1 record');
  });

  it("stacks each species' photographer over its licence along the bottom, with no © doubled", () => {
    const { texts, drawn } = fakeContext();
    const credited = { element, licence: 'CC0', creator: '© Kim' };
    const species = [{ ...SPECIES[0]!, photo: credited }, ...SPECIES.slice(1)];
    drawCaption(drawn, { ...CAPTION, species }, THEME, SHARE_SHAPES.square);
    const written = texts.map(({ text }) => text);
    expect(written).toEqual(expect.arrayContaining(['© Kim', 'CC0', '© Sam', 'CC-BY']));
    expect(written).not.toContain('© © Kim');
    // Robin has no photo, so no credit; Blue tit's has no photographer, so its licence alone.
    expect(written.filter((text) => text === 'CC-BY')).toHaveLength(3);
  });

  it("cuts a long photographer's name short, never the licence", () => {
    const { texts, drawn } = fakeContext(10);
    const photo = { element, licence: 'CC-BY-NC', creator: 'A photographer with a very long name indeed' };
    const species = [{ ...SPECIES[0]!, photo }];
    drawShareImage(drawn, MAP, { ...CAPTION, species }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContainEqual(expect.stringMatching(/^© A .*… · CC-BY-NC$/));
  });

  it("leads the header with a record's names, and fills the foot with its photo and details", () => {
    const { texts, drawn } = fakeContext();
    const photo = { element, licence: 'CC-BY', creator: 'Sam' };
    const details = [
      { label: 'Date', value: '2024-05-06' },
      { label: 'Recorded by', value: 'Ann' },
    ];
    const record = { name: 'Herring gull', isScientific: false, scientificName: 'Larus argentatus', photo, details };
    // The record names the image, so there's no title to edit.
    expect(drawCaption(drawn, { ...CAPTION, record }, THEME, SHARE_SHAPES.square).title).toBeNull();
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).not.toContain(CAPTION.title);
    expect(written).toEqual(
      expect.arrayContaining(['Herring gull', 'Larus argentatus', 'Date', '2024-05-06', 'Ann', '© Sam · CC-BY']),
    );
    expect(texts.find((drawnText) => drawnText.text === 'Larus argentatus')!.font).toMatch(/^italic .*Serif$/);
    // A scientific name alone has no line under it.
    texts.length = 0;
    const scientific = { ...record, name: 'Larus', isScientific: true, scientificName: undefined };
    drawCaption(drawn, { ...CAPTION, record: scientific }, THEME, LANDSCAPE);
    expect(texts.filter((drawnText) => drawnText.text === 'Larus argentatus')).toHaveLength(0);
    // With no photo, its initials and no credit.
    texts.length = 0;
    drawCaption(drawn, { ...CAPTION, record: { ...record, photo: null } }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).not.toContain('© Sam · CC-BY');
  });

  it("says where the record's photo is, and crops it at the viewer's focus", () => {
    const { context, drawn } = fakeContext();
    const panorama = { naturalWidth: 1000, naturalHeight: 100 } as HTMLImageElement;
    const photo = { element: panorama, licence: 'CC-BY', focus: { across: 0, down: 0.5 } };
    const record = { name: 'Herring gull', isScientific: false, photo, details: [] };
    const square = SHARE_SHAPES.square;
    const { recordPhoto } = drawCaption(drawn, { ...CAPTION, record }, THEME, square);
    const toPx = (share: number) => (share * square.width) / 100;
    // It stands in the foot, in the image's lower half, not the header.
    expect(recordPhoto!.top).toBeGreaterThan(50);
    // Cropped from its left edge, the spare hanging off the box's right.
    const [, drawnLeft, , drawnWidth] = context.drawImage.mock.calls.at(-1)!;
    expect(drawnLeft).toBeCloseTo(toPx(recordPhoto!.left));
    expect(drawnWidth).toBeGreaterThan(toPx(recordPhoto!.width));
    const noPhoto = { ...record, photo: null };
    expect(drawCaption(drawn, { ...CAPTION, record: noPhoto }, THEME, LANDSCAPE).recordPhoto).toBeNull();
  });

  it("holds a record's place with a skeleton of its photo and every detail while it loads", () => {
    const { texts, drawn } = fakeContext();
    const loading = { ...CAPTION, species: undefined, isRecordLoading: true };
    expect(drawCaption(drawn, loading, THEME, SHARE_SHAPES.square)).toEqual({ title: null, recordPhoto: null });
    expect(texts.map((drawnText) => drawnText.text)).not.toContain(CAPTION.title);
    // As tall as a loaded record with a photo and all six details, so the foot doesn't jump.
    const detail = { label: 'Date', value: '1st of Jan 2026' };
    const photo = { element, licence: 'CC-BY' };
    const record = { name: 'Herring gull', isScientific: false, photo, details: Array(6).fill(detail) };
    expect(shownBesideSpecies(SHARE_SHAPES.square, 'medium', { isRecordLoading: true })).toEqual(
      shownBesideSpecies(SHARE_SHAPES.square, 'medium', { record }),
    );
  });

  it('draws a skeleton in place of species still loading', () => {
    const { context, texts, drawn } = fakeContext();
    drawCaption(drawn, CAPTION, THEME, LANDSCAPE);
    const plainTexts = texts.length;
    drawCaption(drawn, { ...CAPTION, species: LOADING_SPECIES }, THEME, LANDSCAPE);
    // Five rows of a photo and three lines, with no words, and each image's cards: the header, then the side column.
    expect(context.roundRect).toHaveBeenCalledTimes(23);
    expect(texts).toHaveLength(plainTexts * 2);
  });

  it('says so when nothing is recorded', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, species: [] }, THEME, SHARE_SHAPES.square);
    expect(texts.some(({ text }) => text.startsWith('No species'))).toBe(true);
  });
});

describe('draggedFocus', () => {
  const wide = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
  const box = { width: 50, height: 50 };
  const centred = { across: 0.5, down: 0.5 };

  it('moves the crop against the drag, by the share of the spare width dragged', () => {
    // Scaled to 100 by 50, it has 50 spare across and none down.
    expect(draggedFocus(centred, wide, box, { across: 10, down: 10 })).toEqual({ across: 0.3, down: 0.5 });
  });

  it('moves a tall photo down its spare height only', () => {
    const tall = { naturalWidth: 100, naturalHeight: 200 } as HTMLImageElement;
    // Scaled to 50 by 100, it has 50 spare down and none across.
    expect(draggedFocus(centred, tall, box, { across: 10, down: 10 })).toEqual({ across: 0.5, down: 0.3 });
  });

  it("stops at the photo's edges", () => {
    expect(draggedFocus(centred, wide, box, { across: -100, down: 0 }).across).toBe(1);
    expect(draggedFocus(centred, wide, box, { across: 100, down: 0 }).across).toBe(0);
  });

  it('moves a tall photo only up and down', () => {
    // Scaled to 50 by 100, it has 50 spare down and none across.
    const tall = { naturalWidth: 100, naturalHeight: 200 } as HTMLImageElement;
    expect(draggedFocus(centred, tall, box, { across: 10, down: 10 })).toEqual({ across: 0.5, down: 0.3 });
  });
});
