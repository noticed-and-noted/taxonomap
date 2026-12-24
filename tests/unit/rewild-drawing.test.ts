/** Rewild's pictures: where everything stands in the valley, what is drawn, what a tap finds, and the card to share. */
import { drawCard, summaryOf, titleOf } from '~/lib/rewild/card';
import { readColours } from '~/lib/rewild/colours';
import type { Year } from '~/lib/rewild/ecology';
import { drawPlant } from '~/lib/rewild/plants';
import { coverOf, drawScene, easeYear, setStage, speciesAt, spritesAt } from '~/lib/rewild/scene';
import { legacyOf } from '~/lib/rewild/score';
import { VALLEY_IDS, type Form, type Gait } from '~/lib/rewild/types';
import { valleyOf } from '~/lib/rewild/valleys';
import { madeUp, NAMED_COLOURS, notingContext, playToTheEnd, realTable, wildlifeOf } from './helpers/rewild';

const SIZE = { width: 800, height: 600 };
const LAND = { soil: 0.5, water: 0.5, shade: 0.2 };

beforeEach(() => {
  vi.stubGlobal(
    'Path2D',
    class {
      constructor(readonly path: string) {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

function stageOf(id: (typeof VALLEY_IDS)[number]) {
  const { species, shapes } = wildlifeOf(id);
  return setStage(valleyOf(id), species, shapes);
}
const moment = (year: Year, time = 0, picked: number | null = null) => ({ year, time, picked });
const everyone = (count: number, number = 1): Year => ({ numbers: Array<number>(count).fill(number), land: LAND });

describe('the valley', () => {
  it.each(VALLEY_IDS)('%s draws nobody when empty, and everybody when full', (id) => {
    const stage = stageOf(id);
    expect(spritesAt(stage, moment(everyone(stage.cast.length, 0)), SIZE)).toEqual([]);
    const { context, named } = notingContext();
    const sprites = drawScene(context, stage, moment(everyone(stage.cast.length)), NAMED_COLOURS, SIZE);
    expect(new Set(sprites.map(({ place }) => place)).size).toBe(stage.cast.length);
    const shapes = named('fill').filter(({ values }) => values.length === 2);
    const animals = sprites.filter(({ place }) => stage.shapes[place]);
    expect(shapes).toHaveLength(animals.length);
    expect(shapes.every(({ fill }) => fill === 'animal')).toBe(true);
  });

  it('draws from back to front, and picks a species out', () => {
    const stage = stageOf('gorongosa');
    const wolf = stage.cast.findIndex(({ kind }) => kind === 'apex');
    const tree = stage.cast.findIndex(({ kind }) => kind === 'tree');
    const { context, named } = notingContext();
    const sprites = drawScene(context, stage, moment(everyone(stage.cast.length), 2, wolf), NAMED_COLOURS, SIZE);
    const depths = sprites.map(({ depth }) => depth);
    expect(depths).toEqual(depths.toSorted((back, front) => back - front));
    expect(named('fill').some(({ fill }) => fill === 'picked')).toBe(true);
    const leaves = notingContext();
    drawScene(leaves.context, stage, moment(everyone(stage.cast.length), 2, tree), NAMED_COLOURS, SIZE);
    expect(leaves.named('fill').some(({ fill }) => fill === 'picked')).toBe(true);
  });

  it('moves animals and leaves plants where they are', () => {
    const gaits: Gait[] = ['rooted', 'walks', 'hops', 'flies', 'soars', 'swims'];
    const cast = gaits.map((gait) =>
      madeUp({ gait, scientific: gait, kind: gait === 'rooted' ? 'grass' : 'small', form: 'tuft' }),
    );
    const stage = setStage(
      valleyOf('glen'),
      cast,
      cast.map(() => null),
    );
    const year = everyone(cast.length);
    const [start, later] = [0, 3].map((time) => spritesAt(stage, moment(year, time), SIZE));
    const moved = new Set(
      start!.filter((sprite, index) => sprite.x !== later![index]!.x).map(({ place }) => gaits[place]),
    );
    expect(moved).toEqual(new Set(gaits.slice(1)));
  });

  it('leaves out an animal that has no silhouette', () => {
    const stage = setStage(valleyOf('glen'), [madeUp({ kind: 'apex' })], [null]);
    const { context, named } = notingContext();
    drawScene(context, stage, moment(everyone(1)), NAMED_COLOURS, SIZE);
    expect(named('fill').some(({ fill }) => fill === 'animal')).toBe(false);
  });

  it('greens as plants return', () => {
    const cast = [madeUp(), madeUp({ kind: 'small' })];
    expect(coverOf(cast, everyone(2, 0))).toBe(0);
    expect(coverOf(cast, everyone(2))).toBeCloseTo(1 / 2.2);
    expect(coverOf([...cast, ...cast, ...cast], everyone(6))).toBe(1);
  });

  it('changes a little at a time', () => {
    const [from, to] = [everyone(1, 0), { numbers: [1], land: { soil: 1, water: 1, shade: 0.2 } }];
    expect(easeYear(from, to, 0.5)).toEqual({ numbers: [0.5], land: { soil: 0.75, water: 0.75, shade: 0.2 } });
    expect(easeYear(from, to, 1)).toEqual(to);
  });

  it('finds the front-most species under a tap', () => {
    const box = { width: 20, height: 40, depth: 0, isFacingRight: true };
    const sprites = [
      { ...box, place: 3, x: 100, y: 100 },
      { ...box, place: 5, x: 105, y: 100 },
    ];
    expect(speciesAt(sprites, 103, 80)).toBe(5);
    expect(speciesAt(sprites, 86, 80)).toBe(3);
    expect(speciesAt(sprites, 103, 20)).toBeNull();
    expect(speciesAt(sprites, 103, 150)).toBeNull();
  });
});

describe('plants', () => {
  it.each<[Form, string[]]>([
    ['tuft', ['leaf']],
    ['bush', ['leaf']],
    ['bloom', ['leaf', 'bloom']],
    ['conifer', ['trunk', 'leaf']],
    ['slim', ['trunk', 'leaf']],
    ['baobab', ['trunk', 'leaf']],
  ])('draws a %s in its own colours', (form, colours) => {
    const { context, named } = notingContext();
    drawPlant(context, form, 'leaf', NAMED_COLOURS);
    expect([...new Set(named('fill').map(({ fill }) => fill))]).toEqual(colours);
  });
});

describe('the card', () => {
  const fonts = { serif: 'Serif', sans: 'Sans' };
  const table = realTable('coa');
  const game = playToTheEnd(table, 7);
  const legacy = legacyOf(game, table);

  function cardWords(textWidth?: (text: string) => number) {
    const pen = notingContext(textWidth);
    drawCard(pen.context, stageOf('coa'), game, legacy, { colours: NAMED_COLOURS, fonts });
    return pen.named('fillText');
  }

  it('says whose valley it is and how it went', () => {
    const words = cardWords().map(({ values }) => values[0]);
    expect(words).toContain('Ada’s Côa Valley');
    expect(words).toContain(`${legacy.verdict}. ${legacy.score.toLocaleString('en-GB')} points`);
  });

  it('shrinks a long title and wraps a long line', () => {
    const [short, long] = [cardWords(), cardWords((text) => text.length * 60)];
    expect(short[0]!.font).toBe('600 76px Serif');
    expect(long[0]!.font).toBe('600 40px Serif');
    expect(long.length).toBeGreaterThan(short.length);
  });

  it('puts it in words', () => {
    expect(titleOf('Ada', 'Glen Affric')).toBe('Ada’s Glen Affric');
    expect(summaryOf({ ...legacy, living: 0 })).toBe('Nothing was living there after 50 years.');
    expect(summaryOf({ ...legacy, living: 9, lasting: 4 })).toMatch(/^9 species after 50 years\. 4 still there/);
  });
});

it('reads the scene’s colours from the page', () => {
  const style = { getPropertyValue: (token: string) => ` ${token} ` } as unknown as CSSStyleDeclaration;
  expect(readColours(style)).toMatchObject({ sky: '--valley-sky', animal: '--text', picked: '--accent' });
});
