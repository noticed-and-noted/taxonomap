/** Rewild's run: moves, money, events, news, the score, and the link a finished valley is shared by. */
import { EVENTS, happeningIn, type Scene } from '~/lib/rewild/events';
import {
  choose,
  cull,
  CULL_COST,
  incomeOf,
  isOver,
  LAST_YEAR,
  livingIn,
  MOST_MOVES,
  newGame,
  play,
  release,
  replay,
  toldOf,
  wait,
  YEARS_ALONE,
  type Game,
  type Table,
} from '~/lib/rewild/game';
import { readVisit, tidyName, visitHash } from '~/lib/rewild/link';
import { legacyOf } from '~/lib/rewild/score';
import { VALLEY_IDS } from '~/lib/rewild/types';
import { asSubject, inWords, isInTrouble, readinessOf, thrivingNews } from '~/lib/rewild/words';
import { FOOD_CHAIN, madeUp, plainTable, playToTheEnd, realTable } from './helpers/rewild';

const SEED = 7;
const [GRASS, RABBIT] = [0, 1];
const textsOf = ({ news }: Game) => news.map(({ text }) => text);

/** A run on the made-up valley, with anything about it changed. */
const started = (changes: Partial<Game> = {}, table = plainTable()): Game => ({
  ...newGame(table, SEED, 'Ada'),
  ...changes,
});

const withNumbers = (numbers: number[], changes: Partial<Game> = {}) =>
  started({ now: { ...started().now, numbers }, ...changes });

/** A run stopped at an event, on the made-up valley. */
function facing(id: string, numbers: number[], changes: Partial<Game> = {}): Game {
  const rule = EVENTS.find((event) => event.id === id)!;
  return withNumbers(numbers, { choice: { rule, place: 2, subject: FOOD_CHAIN[2]! }, ...changes });
}

describe('moves', () => {
  it('brings a species back for its price', () => {
    const game = play(started(), plainTable(), release(GRASS))!;
    expect(game.now.numbers[GRASS]).toBeGreaterThan(0);
    expect(game.money).toBe(started().money - 5);
    expect(textsOf(game)).toEqual(['Test grass came back.']);
    expect(game.moves).toBe('a');
    const more = play(game, plainTable(), release(GRASS))!;
    expect(more.now.numbers[GRASS]).toBeGreaterThan(game.now.numbers[GRASS]!);
    expect(more.news).toHaveLength(1);
  });

  it('refuses what cannot be paid for, or is not there', () => {
    const table = plainTable();
    expect(play(started({ money: 1 }), table, release(GRASS))).toBeNull();
    expect(play(started(), table, release(20))).toBeNull();
    expect(play(started(), table, cull(GRASS))).toBeNull();
    expect(play(withNumbers([1, 1, 1], { money: 0 }), table, cull(RABBIT))).toBeNull();
    expect(play(started(), table, choose(0))).toBeNull();
    expect(play(started(), table, '?')).toBeNull();
  });

  it('halves a species, down to moving the last ones away', () => {
    const table = plainTable();
    const game = play(withNumbers([1, 0.12, 0]), table, cull(RABBIT))!;
    expect(game.now.numbers[RABBIT]).toBeCloseTo(0.06);
    expect(game.money).toBe(started().money - CULL_COST);
    const gone = play(game, table, cull(RABBIT))!;
    expect(gone.now.numbers[RABBIT]).toBe(0);
    expect(textsOf(gone)).toEqual(['The last rabbits were moved away.']);
  });

  it('lets a year pass, with an income that grows with the valley', () => {
    const game = play(started(), plainTable(), wait())!;
    expect(game).toMatchObject({ year: 1, money: started().money + incomeOf(started()) });
    expect(game.history).toHaveLength(2);
    const { cast } = realTable('glen');
    const full = { ...started(), now: { ...started().now, numbers: cast.map(() => 1) } };
    expect(incomeOf(full)).toBeGreaterThan(incomeOf(started()));
  });

  it('says what died out and why, and what became common, once', () => {
    const table = plainTable();
    const starving = withNumbers([0, 0.06, 0], { standing: ['gone', 'hungry', 'gone'] });
    expect(textsOf(play(starving, table, wait())!)).toContain('Rabbits died out, with too little to eat.');
    const unexplained = withNumbers([0, 0.06, 0], { standing: ['gone', 'growing', 'gone'] });
    expect(textsOf(play(unexplained, table, wait())!)).toContain('Rabbits died out.');
    let game = withNumbers([0.9, 0, 0]);
    for (let year = 0; year < 3; year++) game = play(game, table, wait())!;
    expect(textsOf(game).filter((text) => text === 'Test grass is common again.')).toHaveLength(1);
  });
});

describe('events', () => {
  const scene = (changes: Partial<Scene> = {}): Scene => ({
    valley: 'glen',
    hasWinter: true,
    cast: FOOD_CHAIN,
    numbers: [0, 0, 0],
    land: { soil: 0.2, water: 0.3, shade: 0 },
    ...changes,
  });
  const ruleOf = (id: string) => EVENTS.find((event) => event.id === id)!;

  it('leave the first years alone, and come in about a third of the rest', () => {
    expect(happeningIn(scene(), SEED, 3)).toBeNull();
    const years = Array.from({ length: 600 }, (_item, index) => happeningIn(scene(), index, 10));
    const share = years.filter(Boolean).length / years.length;
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(0.4);
  });

  it('only happen where they could', () => {
    const wet = scene({ land: { soil: 1, water: 0.9, shade: 0 } });
    expect(ruleOf('drought').about(wet)).toBeNull();
    expect(ruleOf('drought').about(scene())).toBe(-1);
    expect(ruleOf('held-water').about(wet)).toBe(-1);
    expect(ruleOf('held-water').about(scene())).toBeNull();
    expect(ruleOf('winter').about(scene())).toBe(-1);
    expect(ruleOf('winter').about(scene({ hasWinter: false }))).toBeNull();
    expect(ruleOf('fire').about(scene())).toBeNull();
    expect(ruleOf('fire').about(scene({ cast: [madeUp(), madeUp()], numbers: [0.8, 0.8] }))).toBe(-1);
    expect(ruleOf('flood').about(scene())).toBe(-1);
    const wooded = { cast: [madeUp({ kind: 'tree' }), madeUp({ kind: 'tree' })], numbers: [0.6, 0.7] };
    expect(ruleOf('flood').about(scene(wooded))).toBeNull();
    expect(ruleOf('loggers').about(scene(wooded))).toBe(1);
    expect(ruleOf('sickness').about(scene())).toBeNull();
    expect(ruleOf('donor').about(scene({ numbers: [1, 0.6, 0.5] }))).toBe(1);
    expect(ruleOf('film').about(scene({ numbers: [1, 0.6, 0.5] }))).toBe(2);
    expect(ruleOf('poachers').about(scene({ numbers: [1, 0.6, 0.5] }))).toBe(2);
    expect(ruleOf('good-year').about(scene())).toBe(-1);
  });

  it('blame livestock only on top hunters that walk', () => {
    const wolf = madeUp({ kind: 'apex', gait: 'walks' });
    const eagle = madeUp({ kind: 'apex', gait: 'soars' });
    const { about } = ruleOf('livestock');
    expect(about(scene({ cast: [wolf], numbers: [0.4] }))).toBe(0);
    expect(about(scene({ cast: [eagle], numbers: [0.4] }))).toBeNull();
    expect(about(scene())).toBeNull();
  });

  it('wait for an answer before anything else', () => {
    const table = plainTable();
    const game = facing('film', [1, 1, 0.5]);
    expect(play(game, table, wait())).toBeNull();
    expect(play(game, table, release(GRASS))).toBeNull();
    const filmed = play(game, table, choose(0))!;
    expect(filmed.choice).toBeNull();
    expect(filmed.money).toBe(game.money + 18);
    expect(filmed.now.numbers[2]).toBeCloseTo(0.35);
    expect(textsOf(filmed)).toEqual([
      'A film crew. The film was a hit. The red foxes were scared off and lost their young.',
    ]);
    expect(play(game, table, choose(1))!.now.numbers).toEqual([1, 1, 0.5]);
  });

  it('refuse an answer that costs too much, and can finish a species off', () => {
    const table = plainTable();
    const game = facing('poachers', [1, 1, 0.06], { money: 3 });
    expect(play(game, table, choose(0))).toBeNull();
    expect(textsOf(play(game, table, choose(1))!)).toContain('Red foxes died out.');
  });

  it('are told with the species they are about, or animals in general', () => {
    expect(toldOf('Few {name}.', FOOD_CHAIN[1]!)).toBe('Few rabbits.');
    expect(toldOf('Few {name}.', null)).toBe('Few animals.');
  });
});

describe('a whole run', () => {
  it.each(VALLEY_IDS)('in %s replays exactly from its seed and moves', (id) => {
    const table = realTable(id);
    const game = playToTheEnd(table, SEED);
    expect(game.year).toBe(LAST_YEAR);
    expect(replay(table, SEED, 'Ada', game.moves)).toEqual(game);
    expect(play(game, table, wait())).toBeNull();
    expect(play(game, table, release(0))).toBeNull();
  });

  it('is not over while its last year still asks something', () => {
    expect(isOver(facing('film', [1, 1, 1], { year: LAST_YEAR }))).toBe(false);
  });

  it('will not replay moves that break the rules', () => {
    const table = plainTable();
    expect(replay(table, SEED, 'Ada', 'ccccc.')).toBeNull();
    expect(replay(table, SEED, 'Ada', wait().repeat(MOST_MOVES + 1))).toBeNull();
  });
});

describe('the score', () => {
  it('counts what lives, what lasts and the land', () => {
    const table = realTable('lamar');
    const game = playToTheEnd(table, SEED);
    const legacy = legacyOf(game, table);
    expect(legacy.alone).toHaveLength(YEARS_ALONE);
    expect(legacy.living).toBe(livingIn(game.now));
    expect(legacy.lasting).toBe(livingIn(legacy.alone.at(-1)!));
    expect(legacy.score).toBe(legacy.lines.reduce((sum, { points }) => sum + points, 0));
    expect(legacy.score).toBeGreaterThan(legacy.living * 100);
  });

  it('calls a valley nobody touched dust', () => {
    const table = plainTable();
    const legacy = legacyOf(replay(table, SEED, 'Ada', '')!, table);
    expect(legacy).toMatchObject({ living: 0, lasting: 0, verdict: 'Still dust' });
  });

  it('pays for a top hunter that lasts', () => {
    const table: Table = plainTable([madeUp(), madeUp({ kind: 'apex', eats: [0], bite: 0.05 })]);
    const now = { numbers: [1, 0.5], land: { soil: 1, water: 1, shade: 0 } };
    const legacy = legacyOf({ ...newGame(table, SEED, 'Ada'), now }, table);
    expect(legacy.lines[2]).toEqual({ label: '1 top hunters among them', points: 150 });
    expect(legacy.verdict).toBe('Wild for good');
  });
});

describe('the link', () => {
  const run = { valley: 'coa', seed: 2 ** 32 - 1, name: 'Zoë & Co', moves: 'ab..A0' } as const;

  it('brings a run back as it was', () => {
    expect(readVisit(`#${visitHash(run)}`)).toEqual(run);
  });

  it('ignores anything else, and anything damaged', () => {
    expect(readVisit('')).toBeNull();
    expect(readVisit('#main')).toBeNull();
    expect(readVisit('#valley=')).toBeNull();
    expect(readVisit('#valley=99~coa~7~.~Ada')).toBeNull();
    expect(readVisit('#valley=1~narnia~7~.~Ada')).toBeNull();
    expect(readVisit('#valley=1~coa~!~.~Ada')).toBeNull();
    expect(readVisit('#valley=1~coa~zzzzzzzz~.~Ada')).toBeNull();
    expect(readVisit('#valley=1~coa~7~.~%E0%A4')).toBeNull();
    expect(readVisit('#valley=1~coa~7')).toMatchObject({ name: 'Somebody', moves: '' });
  });

  it('tidies names', () => {
    expect(tidyName('  <b>Ada~\u202e  Lovelace\n')).toBe('bAda Lovelace');
    expect(tidyName('x'.repeat(50))).toHaveLength(20);
  });
});

describe('words', () => {
  const named = (english: string, kind: 'grass' | 'tree' | 'grazer' = 'grazer') => madeUp({ english, kind });

  it('puts species in the plural, unless they are spoken of in the mass', () => {
    expect(inWords(named('Grey wolf'))).toBe('grey wolves');
    expect(inWords(named('American bison'))).toBe('American bison');
    expect(inWords(named('Common ostrich'))).toBe('common ostriches');
    expect(inWords(named('Scots pine', 'tree'))).toBe('Scots pines');
    expect(asSubject(named('Purple moor-grass', 'grass'))).toBe('Purple moor-grass');
    expect(thrivingNews(named('Red deer'))).toBe('Red deer are common again.');
  });

  it('reads well for every species that ships', () => {
    const counted = VALLEY_IDS.flatMap((id) => realTable(id).cast).filter(
      ({ kind }) => !['grass', 'flower', 'shrub'].includes(kind),
    );
    for (const species of counted) expect(inWords(species)).not.toMatch(/(?:shs|chs|ss|fs)$/);
  });

  it('says what the valley lacks for a species', () => {
    const year = { numbers: [0.1, 0, 0], land: { soil: 0.1, water: 0.5, shade: 0 } };
    expect(readinessOf(FOOD_CHAIN[0]!, year)).toEqual({ isReady: true, words: 'Ready to come back' });
    expect(readinessOf(FOOD_CHAIN[1]!, year).words).toBe('Needs more to eat');
    expect(readinessOf(named('Oak', 'tree'), year).words).toBe('Needs better soil');
    expect(isInTrouble('hungry')).toBe(true);
    expect(isInTrouble('growing')).toBe(false);
  });
});
