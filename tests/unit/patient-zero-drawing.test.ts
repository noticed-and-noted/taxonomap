// @vitest-environment jsdom
/** Patient Zero's pictures: the globe and what lives on it, the card to share and the replay. */
import { createApp, defineComponent, h, shallowRef } from 'vue';
import { useOutbreakPictures } from '~/composables/useOutbreakPictures';
import * as board from '~/lib/patient-zero/board';
import { CARD_SIZE, drawCard, drawFrame, facing, FRAME_SIZE, reachedBy, recordedBy } from '~/lib/patient-zero/card';
import type { Game } from '~/lib/patient-zero/types';
import { filling, gameOn, notingContext, placeOf, placesIn, tableOf, WORLD } from './helpers/patient-zero';

const table = tableOf('rat');
const VIEW = { lng: 134, lat: -25, radius: 300, middle: [400, 400] as [number, number] };
const COLOURS: board.BoardColours = {
  ...{ space: 'space', sea: 'sea', line: 'line', land: 'land', barren: 'barren', coast: 'coast' },
  ...{ text: 'text', accent: 'accent', danger: 'danger', crowd: ['c1', 'c2', 'c3'] },
};
const LOOK = { colours: COLOURS, fonts: { serif: 'serif', sans: 'sans' } };
const portOf = (id: string) => WORLD.ports.find((port) => port.id === id)!;
const finished = (changes: Partial<Game> = {}) => gameOn(table, { turn: 3, ending: 'time', shares: [0.2], ...changes });

describe('the board', () => {
  it('reads its colours so that a crowd stands out from either theme', () => {
    const styleOf = (colorScheme: string) =>
      ({ colorScheme, getPropertyValue: (name: string) => ` ${name} ` }) as unknown as CSSStyleDeclaration;
    expect(board.readColours(styleOf('dark'))).toMatchObject({ sea: '--surface' });
    expect(board.readColours(styleOf('dark')).crowd.at(-1)).toBe('--ramp-7');
    expect(board.readColours(styleOf('light')).crowd.at(-1)).toBe('--ramp-1');
  });

  it('draws sea, barren land, land and coast', () => {
    const { context, named } = notingContext();
    board.drawGlobe(context, VIEW, table, COLOURS);
    board.drawGlobe(context, VIEW, table, COLOURS);
    expect(
      named('fill')
        .slice(0, 3)
        .map(({ fill }) => fill),
    ).toEqual(['sea', 'barren', 'land']);
    expect(named('stroke').at(-1)!.stroke).toBe('coast');
  });

  it('draws the fuller colonies in the later colours, and none on the far side', () => {
    const drawn = (population: number[]) => {
      const { context, named } = notingContext();
      board.drawColonies(context, VIEW, table, (index) => population[index]!, COLOURS);
      const starts = named('moveTo').map(({ fill }) => fill);
      return new Set(starts);
    };
    expect(drawn(filling(placesIn('AU'), 1))).toEqual(new Set(['c3']));
    expect(drawn(filling(placesIn('AU'), 0.1))).toEqual(new Set(['c1']));
    expect(drawn(filling(placesIn('GB'), 1))).toEqual(new Set());
  });

  it('outlines places on the near side', () => {
    const { context, named } = notingContext();
    board.outlinePlaces(context, VIEW, table, [placeOf('sydney'), placeOf('london')], { colour: 'text', width: 2 });
    expect(named('closePath')).toHaveLength(1);
    expect(named('stroke')[0]!.stroke).toBe('text');
  });

  it('draws the ways of ships, and the ship on those boarded', () => {
    const path = board.shipPath(WORLD, portOf('sydney'), portOf('london'));
    expect(path.length).toBeGreaterThan(50);
    const { context, named } = notingContext();
    const back = [...path].reverse();
    board.drawVoyages(
      context,
      VIEW,
      [
        { path: back, isBoarded: true, progress: 0 },
        { path, isBoarded: false, progress: 0 },
      ],
      COLOURS,
    );
    // Sydney's end of the boarded way; the ship itself and the other's end are behind the globe.
    expect(named('arc')).toHaveLength(1);
    expect(named('arc')[0]!.fill).toBe('accent');
  });

  it('marks the enemies on the near side', () => {
    const { context, named } = notingContext();
    const marks = { colours: COLOURS, beat: 0.5 };
    board.drawHunters(context, VIEW, table, [placeOf('sydney'), placeOf('london')], marks);
    expect(named('arc')).toHaveLength(1);
    expect(named('stroke')[0]!.stroke).toBe('danger');
  });
});

describe('the pictures', () => {
  it('face what was reached, or nothing in particular', () => {
    expect(facing(WORLD, [placeOf('sydney')]).lng).toBeGreaterThan(140);
    expect(facing(WORLD, [])).toEqual({ lng: 0, lat: 12 });
  });

  it('know who was where by a turn', () => {
    const start = placeOf('shanghai');
    const game = finished({ since: WORLD.places.map((_place, index) => (index === start ? 2 : -1)) });
    expect([reachedBy(game, 1)(start), reachedBy(game, 2)(start), reachedBy(game, 2)(start + 1)]).toEqual([0, 0.85, 0]);
    const late = WORLD.records.rat.findIndex((turn) => turn > 5);
    expect([recordedBy(table, 5)(late), recordedBy(table, 42)(late)]).toEqual([0, 0.85]);
  });

  it('put the headline on the card in at most two lines where it fits', () => {
    const { context, named } = notingContext();
    drawCard(context, finished(), table, LOOK);
    const lines = named('fillText').map(({ values }) => values[0]);
    expect(lines).toEqual(
      expect.arrayContaining(['Gary never left home', 'Pest. Held 20% of its world.', 'The real one']),
    );
    const wide = notingContext((text) => text.length * 90);
    drawCard(wide.context, finished({ name: 'Gary the Great' }), table, LOOK);
    expect(wide.named('fillText').length).toBeGreaterThan(lines.length);
  });

  it('date each frame of the replay', () => {
    const { context, named } = notingContext();
    drawFrame(context, finished(), table, 2, LOOK);
    expect(named('fillText')[0]!.values[0]).toBe('1906');
  });
});

describe('saving them', () => {
  const clicked: { name: string; url: string }[] = [];

  /** Runs the composable in a mounted component, on a canvas or without one. */
  function mounted(hasCanvas: boolean) {
    const canvas = shallowRef(hasCanvas ? document.createElement('canvas') : undefined);
    let pictures!: ReturnType<typeof useOutbreakPictures>;
    const component = defineComponent(() => {
      const game = finished();
      pictures = useOutbreakPictures(...([canvas, () => game, () => table] as const));
      return () => h('div');
    });
    const app = createApp(component);
    app.mount(document.createElement('div'));
    return { pictures, unmount: () => app.unmount() };
  }

  beforeEach(() => {
    clicked.length = 0;
    const drawing = notingContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(drawing.context as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,');
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['png'])));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ name: this.download, url: this.href });
    });
    Object.assign(document, { fonts: { load: () => Promise.resolve([]) } });
    Object.assign(URL, { createObjectURL: () => 'blob:gif', revokeObjectURL: () => undefined });
  });
  afterEach(() => vi.restoreAllMocks());

  it('saves the card and the replay', async () => {
    const { pictures, unmount } = mounted(true);
    await vi.waitFor(() => expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalled());
    pictures.saveCard();
    expect(await pictures.cardBlob()).toBeInstanceOf(Blob);
    const saving = pictures.saveReplay();
    expect(pictures.progress.value).toBe(0);
    await saving;
    expect(pictures.progress.value).toBeNull();
    expect(clicked.map(({ name }) => name)).toEqual(['patient-zero.png', 'patient-zero.gif']);
    expect(CARD_SIZE.height).toBeGreaterThan(FRAME_SIZE);
    unmount();
  });

  it('draws nothing where the page has no canvas yet', async () => {
    const { unmount } = mounted(false);
    await new Promise((resolve) => setTimeout(resolve));
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
    unmount();
  });
});
