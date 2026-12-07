// @vitest-environment jsdom
/** The share image: its sizes, the theme it reads, and what it draws where. */
import {
  drawCaption,
  drawShareImage,
  loadShareFonts,
  readShareTheme,
  imageSize,
  scaledSize,
  SHARE_SHAPES,
  coveredByCaption,
  shownBesideSpecies,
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
    expect(imageSize('landscape', 'standard', false)).toEqual({ width: 1200, height: 630 });
    expect(imageSize('portrait', 'high', false)).toEqual({ width: 2160, height: 2700 });
    expect(imageSize('landscape', 'standard', true)).toEqual({ width: 800, height: 420 });
    expect(imageSize('portrait', 'high', true)).toEqual({ width: 960, height: 1200 });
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
  it('fills the image with the map, and insets the title card, the legend and the credits', () => {
    const { context, texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, CAPTION, THEME, LANDSCAPE);
    expect(context.drawImage).toHaveBeenCalledWith(MAP, 0, 0, 1200, 630);
    expect(context.translate.mock.calls[0]).toEqual([30, 30]);
    // 630 tall, less a 30 px inset and the legend's 73.2 px card.
    const [legendOrigin, creditMove] = context.translate.mock.calls.slice(-2);
    expect(legendOrigin![0]).toBe(30);
    expect(legendOrigin![1]).toBeCloseTo(526.8);
    // The credits end at the card's foot, at the right inset.
    expect(creditMove![0]).toBeCloseTo(1170);
    expect(creditMove![1]).toBeCloseTo(600);
    expect(context.strokeText).toHaveBeenCalledWith(texts.at(-1)!.text, 0, 0);
  });

  it('puts the credits below the legend and the species panel in landscape', () => {
    const { context, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, species: [] }, THEME, LANDSCAPE);
    const creditMoves = context.translate.mock.calls.map(([, top]) => Number(top).toFixed(1));
    expect(creditMoves).toContain('613.2');
  });

  it('makes the title card as wide as its longer line, and shorter without details', () => {
    const { context, drawn } = fakeContext(10);
    const cardSize = () => context.roundRect.mock.calls.at(-2)!.slice(2, 4);
    drawShareImage(drawn, MAP, CAPTION, THEME, LANDSCAPE);
    // The details, 39 characters of 10 px, outrun the title; the logo takes 265.2 px before them, 20.4 px after.
    expect(cardSize()[0]).toBeCloseTo(675.6);
    expect(cardSize()[1]).toBeCloseTo(99.6);
    drawShareImage(drawn, MAP, { ...CAPTION, scientificName: undefined, subtitle: '' }, THEME, LANDSCAPE);
    expect(cardSize()[0]).toBeCloseTo(405.6);
    expect(cardSize()[1]).toBeCloseTo(66);
  });

  it('says where the title is, beside the logo, in hundredths of the width, for the field the preview lays over it', () => {
    const { drawn } = fakeContext(10);
    const box = drawCaption(drawn, { ...CAPTION, scientificName: undefined, subtitle: '' }, THEME, LANDSCAPE).title!;
    expect(box).toMatchObject({ top: 2.5, right: 2.5, pad: 1.7, textSize: 3.2 });
    expect(box.left).toBeCloseTo(22.9);
    expect(box.width).toBeCloseTo(13.4);
    expect(box.height).toBeCloseTo(5.5);
  });

  it('scales what floats over the map, keeping it within the image', () => {
    const { context, texts, drawn } = fakeContext();
    const box = drawCaption(drawn, { ...CAPTION, uiScale: 'large' }, THEME, LANDSCAPE).title;
    const titleFont = texts.find(({ text }) => text === 'Barn swallow')!.font;
    expect(parseFloat(titleFont.replace('600 ', ''))).toBeCloseTo(46.08);
    expect(box!.textSize).toBeCloseTo(3.84);
    expect(box!.right).toBeCloseTo(3);
    // The credits end an inset of 36 px in from the right.
    expect(context.translate.mock.calls.at(-1)![0]).toBeCloseTo(1164);
    expect(shownBesideSpecies('landscape', 'large').across).toBeCloseTo(0.658);
    expect(shownBesideSpecies('square', 'large').down).toBeCloseTo(0.52);
    // Along the bottom, the panel still spans the image between its insets.
    drawCaption(drawn, { ...CAPTION, species: [], uiScale: 'large' }, THEME, SHARE_SHAPES.square);
    expect(context.translate.mock.calls.at(-1)![0]).toBeCloseTo(38.88);
  });

  it('gives a portrait image the same parts, larger', () => {
    const { context, drawn } = fakeContext();
    drawShareImage(drawn, MAP, CAPTION, THEME, SHARE_SHAPES.portrait);
    // 1350 tall, less a 32.4 px inset and the legend's 87.48 px card.
    const [legendOrigin, creditMove] = context.translate.mock.calls.slice(-2);
    expect(legendOrigin![0]).toBeCloseTo(32.4);
    expect(legendOrigin![1]).toBeCloseTo(1230.12);
    // The credits end at the card's foot.
    expect(creditMove![0]).toBeCloseTo(1047.6);
    expect(creditMove![1]).toBeCloseTo(1317.6);
  });

  it('writes the title, the scientific name in italic, the details, the legend and the credits', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, CAPTION, THEME, LANDSCAPE);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual([
      'Barn swallow',
      'Hirundo rustica',
      ' · Migration · 2000–2025',
      'Records per cell',
      '1',
      '1B',
      'GBIF.org · Map © OpenStreetMap',
    ]);
    expect(texts.find((drawnText) => drawnText.text === 'Hirundo rustica')!.font).toMatch(/^italic .*Serif$/);
    expect(texts.find((drawnText) => drawnText.text === 'Barn swallow')!.font).toMatch(/^600 /);
  });

  it("labels every other colour of the ramp, and words at the bar's two ends", () => {
    const { texts, drawn } = fakeContext();
    const labels = ['1', '2', '3', '4', '5', '6', '7'];
    const legend = { title: 'Records per cell', colours: labels, labels };
    drawShareImage(drawn, MAP, { ...CAPTION, legend }, THEME, LANDSCAPE);
    // A 228 px bar of seven colours, from 20.4 px inside the card; the fake measures a character as 1 px.
    const numbers = texts.filter((drawnText) => labels.includes(drawnText.text));
    expect(numbers.map((drawnText) => drawnText.text)).toEqual(['1', '3', '5', '7']);
    expect(numbers.map((drawnText) => drawnText.left)).toEqual(
      [0, 1, 2, 3].map((index) => expect.closeTo(20.4 + index * (1 + (228 - 4) / 3))),
    );
    const words = { title: 'Cells', colours: ['a', 'b'], labels: ['Before', 'New'], hasEndLabels: true };
    drawShareImage(drawn, MAP, { ...CAPTION, legend: words }, THEME, LANDSCAPE);
    expect(texts.find((drawnText) => drawnText.text === 'New')!.left).toBeCloseTo(20.4 + 228 - 3);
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

  it("writes a GIF frame's month in the serif on a pill at the top right", () => {
    const { context, texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, stepLabel: 'April' }, THEME, LANDSCAPE);
    // The title card, the pill, then the legend's card.
    expect(context.roundRect).toHaveBeenCalledTimes(3);
    expect(texts.find((drawnText) => drawnText.text === 'April')!.font).toMatch(/^600 .*px Serif$/);
  });

  it("draws Analyse's species down the side in landscape, its bars under the years, under a card with the logo alone", () => {
    const { texts, drawn } = fakeContext();
    const featured = {
      name: 'Barn swallow',
      isScientific: false,
      scientificName: 'Hirundo rustica',
      photo: null,
      details: [{ label: 'Years', value: '2001–2010' }],
    };
    const timeline = {
      bars: [
        { value: 10, fresh: 0, label: 'J' },
        { value: 40, fresh: 0, label: 'F' },
      ],
      current: 1,
      isStacked: false,
      isYearOnly: false,
    };
    const caption = { ...CAPTION, subtitle: '', featured, timeline, stepLabel: 'April' };
    expect(drawCaption(drawn, caption, THEME, LANDSCAPE)).toEqual({ title: null, recordPhoto: null });
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual(
      expect.arrayContaining(['Barn swallow', 'Hirundo rustica', '2001–2010', 'April', 'J', 'F']),
    );
    // With the bars beside them, the years go without their label, as in the tray.
    expect(written).not.toContain('Years');
    // The name is drawn once, in the panel: the card holds no title.
    expect(written.filter((text) => text === 'Barn swallow')).toHaveLength(1);
  });

  it("draws Analyse's species along the bottom as a short tray, its names and years beside the photo", () => {
    const { texts, drawn } = fakeContext();
    const element = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
    const featured = {
      name: 'Barn swallow',
      isScientific: false,
      scientificName: 'Hirundo rustica',
      photo: { element, licence: 'CC-BY', creator: 'Sam' },
      details: [
        { label: 'Years', value: '2001–2010' },
        { label: 'Sources', value: 'Citizen science' },
      ],
    };
    drawCaption(drawn, { ...CAPTION, subtitle: '', featured }, THEME, SHARE_SHAPES.square);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual(
      expect.arrayContaining([
        'Barn swallow',
        'Hirundo rustica',
        '2001–2010 · Citizen science',
        'Image by Sam · CC-BY',
      ]),
    );
    const left = (text: string) => texts.find((drawnText) => drawnText.text === text)!.left;
    // Beside the photo, under the names.
    expect(left('2001–2010 · Citizen science')).toBe(left('Barn swallow'));
    expect(left('Image by Sam · CC-BY')).toBe(left('Barn swallow'));
    // A scientific name alone has no line under it.
    texts.length = 0;
    const scientificOnly = { ...featured, name: 'Hirundo rustica', isScientific: true, scientificName: undefined };
    drawCaption(drawn, { ...CAPTION, subtitle: '', featured: scientificOnly }, THEME, SHARE_SHAPES.square);
    expect(texts.filter((drawnText) => drawnText.text === 'Hirundo rustica')).toHaveLength(1);
    // A photo with no named creator credits its licence alone; no photo, no credit.
    texts.length = 0;
    const unnamed = { ...featured, photo: { element, licence: 'CC0' } };
    drawCaption(drawn, { ...CAPTION, subtitle: '', featured: unnamed }, THEME, SHARE_SHAPES.square);
    expect(texts.map((drawnText) => drawnText.text)).toContain('Image · CC0');
    texts.length = 0;
    drawCaption(
      drawn,
      { ...CAPTION, subtitle: '', featured: { ...featured, photo: null } },
      THEME,
      SHARE_SHAPES.square,
    );
    expect(texts.map((drawnText) => drawnText.text).join()).not.toContain('Image');
  });

  it("fills the tray's right with the timeline's bars, the frame's step in accent", () => {
    const { context, texts, drawn } = fakeContext();
    const fills: string[] = [];
    context.fillRect.mockImplementation(() => fills.push(context.fillStyle));
    const featured = { name: 'Barn swallow', isScientific: false, photo: null, details: [] };
    const bars = [
      { value: 4, fresh: 1, label: '2001' },
      { value: 8, fresh: 3 },
      { value: 2, fresh: 2, label: '2003' },
    ];
    const drawTray = (timeline: ShareCaption['timeline']) => {
      fills.length = 0;
      drawCaption(drawn, { ...CAPTION, subtitle: '', featured, timeline }, THEME, SHARE_SHAPES.square);
      return fills.filter((fill) => fill.startsWith('bar') || fill === 'accent');
    };
    expect(drawTray({ bars, current: 1, isStacked: false, isYearOnly: false })).toEqual(['bar', 'accent', 'bar']);
    // Spread by first record stacks each year's new cells on those recorded before.
    expect(drawTray({ bars, current: 2, isStacked: true, isYearOnly: false })).toEqual([
      'barBefore',
      'barNew',
      'barBefore',
      'barNew',
      'accent',
    ]);
    // Labelled bars have their label under them, and the bars fill the tray right of the names.
    const label = texts.find((drawnText) => drawnText.text === '2001')!;
    const name = texts.find((drawnText) => drawnText.text === 'Barn swallow')!;
    expect(texts.map((drawnText) => drawnText.text)).toContain('2003');
    expect(label.left).toBeGreaterThan(name.left + 'Barn swallow'.length);
    // While they are counted, still skeleton bars hold their place, with no step picked out.
    expect(drawTray({ bars, current: 1, isStacked: false, isYearOnly: false, isLoading: true })).toEqual([]);
    expect(fills.filter((fill) => fill === 'border').length).toBeGreaterThanOrEqual(bars.length);
    // With nothing in view, a line says so in place of the bars.
    texts.length = 0;
    const empty = bars.map((bar) => ({ ...bar, value: 0, fresh: 0 }));
    expect(drawTray({ bars: empty, current: 1, isStacked: false, isYearOnly: false })).toEqual([]);
    expect(texts.map((drawnText) => drawnText.text)).toContain('No records in view');
    drawTray({ bars: empty, current: 1, isStacked: true, isYearOnly: false });
    expect(texts.map((drawnText) => drawnText.text)).toContain('No cells in view');
    // With no bars yet, the names have the tray to themselves.
    expect(drawTray({ bars: [], current: 0, isStacked: false, isYearOnly: false })).toEqual([]);
  });

  it("scales a heat map's shares of the group's records, all under 1, to the chart's height", () => {
    const { context, drawn } = fakeContext();
    const featured = { name: 'Spotted lanternfly', isScientific: false, photo: null, details: [] };
    const heightsOf = (scale: number) => {
      context.fillRect.mockClear();
      const bars = [0.001, 0.003].map((value) => ({ value: value * scale, fresh: 0 }));
      const timeline = { bars, current: 0, isStacked: false, isYearOnly: false };
      drawCaption(drawn, { ...CAPTION, subtitle: '', featured, timeline }, THEME, SHARE_SHAPES.square);
      return context.fillRect.mock.calls.slice(-2).map(([, , , height]) => height as number);
    };
    expect(heightsOf(1)).toEqual(heightsOf(1000));
  });

  it("keys a Spread frame's year in the legend card, as the map's legend dock does", () => {
    const { context, texts, drawn } = fakeContext();
    const timeline = { bars: [{ value: 40, fresh: 10 }], current: 0, isStacked: true, isYearOnly: false };
    drawShareImage(drawn, MAP, { ...CAPTION, timeline, stepLabel: '2003' }, THEME, LANDSCAPE);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).toEqual(expect.arrayContaining(['Cells in 2003', '~10 new', '~40 in all']));
    // The bar splits to scale: a quarter new.
    const [newSwatch, beforeSwatch] = context.fillRect.mock.calls.slice(-2);
    expect(newSwatch![2] * 3).toBeCloseTo(beforeSwatch![2]);
    // While the cells are counted, a grey bar holds the card's place.
    texts.length = 0;
    drawShareImage(
      drawn,
      MAP,
      { ...CAPTION, timeline: { ...timeline, isLoading: true }, stepLabel: '2003' },
      THEME,
      LANDSCAPE,
    );
    expect(texts.map((drawnText) => drawnText.text)).toContain('Cells in 2003');
    expect(texts.map((drawnText) => drawnText.text).join()).not.toContain('new');
    // Without a step (or with no legend), the legend is as given.
    texts.length = 0;
    drawShareImage(drawn, MAP, { ...CAPTION, timeline }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContain('Records per cell');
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
    // The title gets 854.4 px beside the logo; at 38.4 px each character takes 23.04, so 37 fit.
    expect(fontPx(titleOf('A short name').font)).toBeCloseTo(38.4);
    const longerTitle = 'A name of forty-five characters, to shrink it';
    const longer = titleOf(longerTitle);
    expect(longer.text).toBe(longerTitle);
    expect(fontPx(longer.font)).toBeCloseTo((38.4 * 854.4) / (45 * 23.04));
    const longest = titleOf('A name far too long to fit even at sixty per cent of its size, so it is cut');
    expect(longest.text).toMatch(/…$/);
    expect(fontPx(longest.font)).toBeCloseTo(23.04);
  });
});

describe('the species panel', () => {
  const element = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
  const SPECIES = ['Great tit', 'Blackbird', 'Blue tit', 'Robin', 'Parus major'].map((name, index) => ({
    name,
    isScientific: index === 4,
    records: 1000,
    photo: index === 3 ? null : { element, licence: 'CC-BY', creator: index === 2 ? undefined : 'Sam' },
  }));

  it('stands down the right in landscape and along the bottom otherwise, the legend kept clear above it', () => {
    const { context, drawn } = fakeContext();
    const caption = { ...CAPTION, species: SPECIES };
    const landscapeBox = drawCaption(drawn, caption, THEME, LANDSCAPE).title;
    expect(landscapeBox!.right).toBeCloseTo(30.5);
    expect(context.translate.mock.calls.at(-1)).toEqual([858, 30]);
    drawCaption(drawn, caption, THEME, SHARE_SHAPES.square);
    const [legendOrigin, , panelOrigin] = context.translate.mock.calls.slice(-3);
    // 1080 tall, less a 32.4 px inset and a 399.6 px panel, then a 21.6 px gap and the legend's 87.48 px card.
    expect(panelOrigin![1]).toBeCloseTo(648);
    expect(legendOrigin![1]).toBeCloseTo(538.92);
    expect(shownBesideSpecies('landscape', 'medium').across).toBeCloseTo(0.715);
    expect(shownBesideSpecies('square', 'medium').down).toBeCloseTo(0.6);
    // Analyse's shorter tray leaves more showing.
    const featured = { name: 'Barn swallow', isScientific: false, photo: null, details: [] };
    expect(shownBesideSpecies('square', 'medium', { featured }).down).toBeCloseTo(0.8);
    // A record's panel is as tall as its details need, down to a floor.
    const detail = { label: 'Date', value: '1st of Jan 2026' };
    const fewDetails = shownBesideSpecies('square', 'medium', { record: { ...featured, details: [detail] } }).down;
    const allDetails = shownBesideSpecies('square', 'medium', {
      record: { ...featured, details: Array(6).fill(detail) },
    });
    expect(fewDetails).toBeCloseTo(0.69);
    expect(allDetails.down).toBeGreaterThan(0.6);
    expect(allDetails.down).toBeLessThan(fewDetails);
  });

  it('says what it covers at each edge, leaving out the legend only where that would leave too little map', () => {
    const portrait = coveredByCaption('portrait', 'medium', true);
    // The title card's foot, and the legend's top above the panel.
    expect(portrait.top).toBeCloseTo(14.5);
    expect(portrait.bottom).toBeCloseTo(50.1);
    expect(coveredByCaption('portrait', 'medium', false).bottom).toBeCloseTo(11.1);
    expect(coveredByCaption('landscape', 'medium', true)).toMatchObject({ right: 28.5 });
    expect(coveredByCaption('landscape', 'medium', false)).toMatchObject({ right: 0 });
    // Square and large, the legend is left out: the panel's 37 and 3 units alone, 1.2 times as large.
    expect(coveredByCaption('square', 'large', true).bottom).toBeCloseTo(48);
  });

  it('gives a lone species a card of its own: in the corner in landscape and square, covering only the foot', () => {
    const { texts, drawn } = fakeContext();
    drawCaption(drawn, { ...CAPTION, species: SPECIES.slice(0, 1), isLoneSpecies: true }, THEME, SHARE_SHAPES.square);
    expect(texts.map(({ text }) => text)).toContain('Great tit');
    expect(shownBesideSpecies('landscape', 'medium', { isLoneSpecies: true })).toEqual({ across: 1, down: 1 });
    expect(shownBesideSpecies('portrait', 'medium', { isLoneSpecies: true }).down).toBeLessThan(1);
    // Square: the inset and the card, its 4:3 photo 28.8 wide and its names under it.
    const square = coveredByCaption('square', 'medium', true, true);
    expect(square.right).toBe(0);
    expect(square.bottom).toBeCloseTo(35.8);
    // Landscape has too little height to keep the card clear as well.
    expect(coveredByCaption('landscape', 'medium', true, true)).toMatchObject({ right: 0, bottom: 0 });
  });

  it('counts a single record in the singular', () => {
    const { texts, drawn } = fakeContext();
    const lone = [{ ...SPECIES[0]!, records: 1 }];
    drawCaption(drawn, { ...CAPTION, species: lone, isLoneSpecies: true }, THEME, SHARE_SHAPES.square);
    expect(texts.map(({ text }) => text)).toContain('1 record');
  });

  it("sets a lone species' card along the bottom in portrait, and says so while it has none", () => {
    const { texts, drawn } = fakeContext();
    drawCaption(drawn, { ...CAPTION, species: [], isLoneSpecies: true }, THEME, SHARE_SHAPES.portrait);
    expect(texts.some(({ text }) => text.startsWith('No species'))).toBe(true);
  });

  it('writes a lone legend label at the bar’s left', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(
      drawn,
      MAP,
      { ...CAPTION, legend: { title: 'Records', colours: ['a'], labels: ['1'] } },
      THEME,
      LANDSCAPE,
    );
    expect(texts.find(({ text }) => text === '1')!.left).toBeCloseTo(20.4);
  });

  it('keeps the rows beside the map at their medium size at the large scale, so they never run into each other', () => {
    const rowFont = (uiScale: 'medium' | 'large') => {
      const { texts, drawn } = fakeContext();
      drawCaption(drawn, { ...CAPTION, species: SPECIES, uiScale }, THEME, LANDSCAPE);
      return parseFloat(texts.find(({ text }) => text === 'Blackbird')!.font.replace('600 ', ''));
    };
    expect(rowFont('large')).toBeCloseTo(rowFont('medium'));
  });

  it('credits each photo, and shows initials where there is none', () => {
    const { texts, drawn } = fakeContext();
    drawShareImage(drawn, MAP, { ...CAPTION, species: SPECIES }, THEME, LANDSCAPE);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written.filter((text) => text === '© Sam · CC-BY')).toHaveLength(3);
    expect(written).toContain('CC-BY');
    expect(written).toContain('R');
    expect(texts.find((drawnText) => drawnText.text === 'Parus major')!.font).toMatch(/^italic/);
  });

  it("cuts a long photographer's name short, never the licence", () => {
    const { texts, drawn } = fakeContext(10);
    const photo = { element, licence: 'CC-BY-NC', creator: 'A photographer with a very long name indeed' };
    const species = [{ ...SPECIES[0]!, photo }];
    drawShareImage(drawn, MAP, { ...CAPTION, species }, THEME, LANDSCAPE);
    expect(texts.map((drawnText) => drawnText.text)).toContainEqual(expect.stringMatching(/^© A .*… · CC-BY-NC$/));
  });

  it("draws a record in the species' place: its photo and names, then its details, with no title", () => {
    const { texts, drawn } = fakeContext();
    const photo = { element, licence: 'CC-BY', creator: 'Sam' };
    const details = [
      { label: 'Date', value: '2024-05-06' },
      { label: 'Recorded by', value: 'Ann' },
    ];
    const record = { name: 'Herring gull', isScientific: false, scientificName: 'Larus argentatus', photo, details };
    // The card holds the logo alone: the record names the image, so there's no title to draw or edit.
    expect(drawCaption(drawn, { ...CAPTION, record }, THEME, SHARE_SHAPES.square).title).toBeNull();
    const written = texts.map((drawnText) => drawnText.text);
    expect(written).not.toContain(CAPTION.title);
    expect(written).toEqual(expect.arrayContaining(['Herring gull', 'Larus argentatus', 'Date', '2024-05-06', 'Ann']));
    expect(texts.find((drawnText) => drawnText.text === 'Larus argentatus')!.font).toMatch(/^italic .*Serif$/);
    // A scientific name alone has no line under it.
    texts.length = 0;
    drawCaption(
      drawn,
      { ...CAPTION, record: { ...record, name: 'Larus', isScientific: true, scientificName: undefined } },
      THEME,
      LANDSCAPE,
    );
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
    // Cropped from its left edge, the spare hanging off the box's right.
    const [, drawnLeft, , drawnWidth] = context.drawImage.mock.calls.at(-1)!;
    // Drawn from the panel's top left.
    const [panelLeft] = context.translate.mock.calls.at(-1)!;
    expect(panelLeft + drawnLeft).toBeCloseTo(toPx(recordPhoto!.left));
    expect(drawnWidth).toBeGreaterThan(toPx(recordPhoto!.width));
    const noPhoto = { ...record, photo: null };
    expect(drawCaption(drawn, { ...CAPTION, record: noPhoto }, THEME, LANDSCAPE).recordPhoto).toBeNull();
  });

  it('draws a skeleton in place of species still loading', () => {
    const { context, texts, drawn } = fakeContext();
    drawCaption(drawn, CAPTION, THEME, LANDSCAPE);
    const [plainShapes, plainTexts] = [context.roundRect.mock.calls.length, texts.length];
    drawCaption(drawn, { ...CAPTION, species: LOADING_SPECIES }, THEME, LANDSCAPE);
    // The panel, the lead's photo and two lines, then four rows of a photo and three lines, with no words.
    expect(context.roundRect.mock.calls.length - plainShapes * 2).toBe(20);
    expect(texts).toHaveLength(plainTexts * 2);
  });

  it('says so when nothing is recorded, and wraps the credits that do not fit beside the legend', () => {
    const { texts, drawn } = fakeContext(15);
    const credit = 'Map © OpenStreetMap contributors, OpenFreeMap';
    drawShareImage(drawn, MAP, { ...CAPTION, credit, species: [] }, THEME, SHARE_SHAPES.square);
    const written = texts.map((drawnText) => drawnText.text);
    expect(written.some((text) => text.startsWith('No species'))).toBe(true);
    expect(written).not.toContain(`GBIF.org · ${credit}`);
    expect(written).toContainEqual(expect.stringMatching(/OpenFreeMap$/));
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
