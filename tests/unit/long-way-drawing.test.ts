/** The Long Way's pictures: the globe, the board on it, what moves over it, the wind and the card to share. */
import { boardState, cellKind, drawBoard, foodStep, type BoardColours } from '~/lib/long-way/board';
import { CARD_SIZE, drawCard, viewOfRoute, wrapText } from '~/lib/long-way/card';
import { readColours } from '~/lib/long-way/colours';
import { dragged, headingOnCanvas, pointUnder, projector, turnedTowards, type GlobeView } from '~/lib/long-way/globe';
import { grid } from '~/lib/long-way/grid';
import { drawOverlay, drawTraveller, pathPoints, whereabouts, type Scene } from '~/lib/long-way/overlay';
import { SHAPES } from '~/lib/long-way/shapes';
import { distanceKm, toLngLat, toVector } from '~/lib/long-way/vectors';
import { drift, drawWind, scatter } from '~/lib/long-way/wind';
import { everywhere, notingContext, plainTable, plainWorld, run } from './helpers/long-way';

const VIEW: GlobeView = { lng: 0, lat: 0, radius: 100, middle: [200, 150] };
const COLOURS: BoardColours = {
  ...{ space: 'space', sea: 'sea', land: 'land', line: 'line', coast: 'coast' },
  ...{ ice: 'ice', text: 'text', accent: 'accent', food: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'] },
};

beforeEach(() => vi.stubGlobal('Path2D', class {}));
afterEach(() => vi.unstubAllGlobals());

describe('the view of the globe', () => {
  it('puts what it faces in the middle, east to the right and north up', () => {
    const project = projector(VIEW);
    expect(project(toVector(0, 0))).toMatchObject({ left: 200, top: 150, depth: 1 });
    expect(project(toVector(90, 0)).left).toBeCloseTo(300);
    expect(project(toVector(0, 90)).top).toBeCloseTo(50);
    expect(project(toVector(180, 0)).depth).toBeCloseTo(-1);
  });

  it('finds the point under the pointer, and none off the globe', () => {
    const point = pointUnder({ ...VIEW, lng: 30, lat: 10 }, 220, 130)!;
    const spot = projector({ ...VIEW, lng: 30, lat: 10 })(point);
    expect([spot.left, spot.top]).toEqual([expect.closeTo(220), expect.closeTo(130)]);
    expect(pointUnder(VIEW, 0, 0)).toBeNull();
  });

  it('turns with a drag, but never upside down', () => {
    expect(dragged(VIEW, 10, 0).lng).toBeLessThan(0);
    expect(dragged(VIEW, 0, 1000).lat).toBe(85);
    expect(dragged(VIEW, 0, -1000).lat).toBe(-85);
  });

  it('turns the short way round to a place', () => {
    const turned = turnedTowards({ ...VIEW, lng: 170 }, { lng: -170, lat: 20 }, 0.5);
    expect(Math.abs(turned.lng)).toBeCloseTo(180);
    expect(turned.lat).toBe(10);
  });

  it('reads headings clockwise from up', () => {
    const project = projector(VIEW);
    expect(headingOnCanvas(project, toVector(0, 0), toVector(0, 10))).toBeCloseTo(0);
    expect(headingOnCanvas(project, toVector(0, 0), toVector(10, 0))).toBeCloseTo(Math.PI / 2);
  });
});

describe('the board', () => {
  it('climbs the ramp with the kinds of food recorded', () => {
    expect([1, 2, 4, 6, 9, 30].map(foodStep)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('tells ice, land, sea, food and blanks apart', () => {
    const kind = (table: ReturnType<typeof plainTable>) => cellKind(table.journey, table.world, table.wildlife, 5, 8);
    const frozen = { ...plainWorld(), ice: new Map([[5, 0b1000_0000]]) };
    expect(kind(plainTable('tern', [], frozen))).toBe('ice');
    expect(kind(plainTable('tern', [], plainWorld({ land: 9 })))).toBe('plain-land');
    expect(kind(plainTable('swallow'))).toBe('plain-sea');
    expect(kind(plainTable('tern', [everywhere({})]))).toBe('food-1');
    expect(kind(plainTable('tern', [], plainWorld({ effort: 0 })))).toBe('uncharted');
    expect(kind(plainTable('tern'))).toBe('poor');
  });

  it('fills the near side once per colour, dims the dark and draws the coast', () => {
    const { journey, wildlife } = plainTable('tern', [everywhere({ months: new Map([[0, 0b1000_0000]]) })]);
    const world = {
      ...plainWorld(),
      coast: [
        [
          [0, 0],
          [10, 0],
          [170, 0],
          [20, 5],
        ] as [number, number][],
      ],
    };
    const state = boardState(journey, world, wildlife, 0);
    state.kinds = state.kinds.map(
      (_kind, index) => (['ice', 'plain-land', 'plain-sea', 'uncharted', 'food-2'] as const)[index % 5]!,
    );
    state.kinds[1] = 'food-9';
    const { context, named } = notingContext();
    drawBoard(context, { ...VIEW, lat: 80 }, world, state, COLOURS);
    expect(new Set(named('fill').map((call) => call.fill))).toEqual(
      new Set(['space', 'ice', 'land', 'sea', 'f2', 'f6']),
    );
    expect(named('stroke').map((call) => call.stroke)).toEqual(['line', 'line', 'line', 'space', 'coast']);
    drawBoard(context, { ...VIEW, lat: 80 }, world, state, COLOURS);
    expect(state.dark.some(Boolean)).toBe(true);
  });
});

describe('what moves over the board', () => {
  const near = grid().filter((cell) => Math.abs(cell.lat) < 20 && Math.abs(cell.lng) < 20);
  const far = grid().find((cell) => Math.abs(cell.lng) > 175 && Math.abs(cell.lat) < 5)!.index;
  const [start, next, last] = [near[0]!.index, near[0]!.neighbours[0]!, near[0]!.neighbours[1]!];
  const scene: Scene = {
    ...{
      traveller: 'tern',
      track: [start, next],
      moved: 1,
      reach: [last, far],
      pushes: [far],
      preview: [last],
      beat: 0.5,
    },
    ...{ kin: [start, far], goal: last, ghost: [start, last] },
  };

  it('keeps the ends of a rounded way', () => {
    const points = pathPoints([start, next, last]);
    expect(points).toHaveLength(13);
    expect(points[0]).toBe(grid()[start]!.centre);
    expect(distanceKm(points.at(-1)!, grid()[last]!.centre)).toBeLessThan(1);
  });

  it('faces north before it sets off, then the way it goes', () => {
    expect(whereabouts([start], 1).towards).toEqual([0, 0, 1]);
    const half = whereabouts([start, next], 0.5);
    expect(distanceKm(half.at, grid()[start]!.centre)).toBeCloseTo(distanceKm(half.at, grid()[next]!.centre), 5);
    expect(whereabouts([start, next], 1).at).toBe(grid()[next]!.centre);
  });

  it('draws the choices, the rival and the traveller while it waits', () => {
    const { context, named } = notingContext();
    drawOverlay(context, VIEW, scene, COLOURS);
    // The rival and the traveller.
    expect(named('rotate')).toHaveLength(2);
    // The goal's two rings and one of the two dots, the other being out of sight.
    expect(named('arc')).toHaveLength(3);
  });

  it('hides the choices as it moves, and the rival when there is none', () => {
    const { context, named } = notingContext();
    drawOverlay(context, VIEW, { ...scene, moved: 0.4, ghost: null }, COLOURS);
    expect(named('setLineDash')).toHaveLength(0);
    expect(named('rotate')).toHaveLength(1);
    const unpicked = notingContext();
    drawOverlay(unpicked.context, VIEW, { ...scene, preview: [], ghost: [] }, COLOURS);
    // Only the cells it would have to push on for: on, and off again.
    expect(unpicked.named('setLineDash')).toHaveLength(2);
  });

  it('draws nothing behind the globe', () => {
    const { context, calls, named } = notingContext();
    const place = whereabouts([far], 1);
    drawTraveller(context, projector(VIEW), 'monarch', place, { size: 30, fill: 'accent', edge: 'space' });
    expect(calls).toHaveLength(0);
    drawOverlay(context, VIEW, { ...scene, goal: far, kin: [] }, COLOURS);
    expect(named('arc')).toHaveLength(0);
  });

  it('has an outline for every traveller', () => {
    for (const shape of Object.values(SHAPES)) expect(shape).toMatch(/^M.*Z$/);
  });
});

describe('the wind', () => {
  const breeze = () => ({ east: 10, north: 0, celsius: 10 });

  it('carries streaks along, and starts them again when they run out', () => {
    const at = toVector(0, 0);
    const [moved, renewed] = drift(
      [
        { at, cell: 0, left: 2 },
        { at, cell: 0, left: 0.01 },
      ],
      breeze,
      0.5,
      () => 0.25,
    );
    expect(toLngLat(moved!.at)[0]).toBeGreaterThan(1);
    expect(moved!.left).toBe(1.5);
    expect(renewed!.left).toBe(3.5);
  });

  it('scatters them all over and draws the near ones', () => {
    const streaks = scatter(200);
    const { context, named } = notingContext();
    drawWind(context, projector(VIEW), drift(streaks, breeze, 0.01), breeze, 'text');
    expect(named('stroke').length).toBeGreaterThan(40);
    expect(named('stroke').length).toBeLessThan(160);
  });
});

describe('the card', () => {
  it('faces the route', () => {
    const cells = [247, 247];
    expect(viewOfRoute(cells, 10, [0, 0])).toMatchObject({ lng: expect.closeTo(0) as number, radius: 10 });
  });

  it('wraps words to a width, keeping one too long for it', () => {
    const { context } = notingContext();
    expect(wrapText(context, 'one two three', 80)).toEqual(['one two', 'three']);
    expect(wrapText(context, 'extraordinarily long', 80)).toEqual(['extraordinarily', 'long']);
  });

  it('shows how it ended, how far it got and what it scored', () => {
    const table = plainTable('tern', [everywhere({})]);
    const game = run(table, { ending: { kind: 'hunted', by: 'a great skua' }, phase: 'over' });
    const state = boardState(table.journey, table.world, table.wildlife, 0);
    const look = { colours: COLOURS, fonts: { serif: 'Serif', sans: 'Sans' }, score: 1234 };
    // Letters so wide that the headline has to shrink.
    const { context, named } = notingContext((text) => text.length * 100);
    drawCard(context, game, table, state, look);
    const words = named('fillText').map((call) => call.values[0]);
    expect(words.join(' ')).toContain('Pip was eaten by');
    expect(words).toContain('An Arctic tern. 0 km, 1,234 points.');
    expect(named('fillRect')[0]!.values).toEqual([0, 0, CARD_SIZE.width, CARD_SIZE.height]);

    const roomy = notingContext((text) => text.length);
    drawCard(roomy.context, game, table, state, look);
    expect(roomy.named('fillText').map((call) => call.values[0])).toContain('Pip was eaten by a great skua');
  });
});

it('reads its colours from the design tokens', () => {
  const style = { getPropertyValue: (name: string) => ` ${name} ` } as CSSStyleDeclaration;
  expect(readColours(style)).toMatchObject({ space: '--bg', ice: '--map-ice', accent: '--accent' });
  expect(readColours(style).food).toHaveLength(6);
});
