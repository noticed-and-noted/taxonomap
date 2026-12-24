/** Rewild's rules for one year: food, land, helpers, crowding, and what is said to be holding a species back. */
import { COMMON, fedOf, fitOf, nextYear, standings, TOO_FEW, type Year } from '~/lib/rewild/ecology';
import { chance, hash, weighted } from '~/lib/rewild/random';
import { VALLEY_IDS, type Land, type Species } from '~/lib/rewild/types';
import { VALLEYS } from '~/lib/rewild/valleys';
import { webLinks, webNodes } from '~/lib/rewild/web';
import { FOOD_CHAIN, madeUp, realTable } from './helpers/rewild';

const GOOD_LAND: Land = { soil: 1, water: 1, shade: 0 };
const at = (numbers: number[], land = GOOD_LAND): Year => ({ numbers, land });

/** The valley after some years with nobody touching it. */
function after(years: number, cast: readonly Species[], start: Year, bare = GOOD_LAND): Year {
  let now = start;
  for (let year = 0; year < years; year++) now = nextYear(cast, now, bare);
  return now;
}

describe('a year', () => {
  it('spreads grass on good soil', () => {
    expect(after(20, [madeUp()], at([0.15])).numbers[0]).toBeGreaterThan(0.95);
  });

  it('starves what has nothing to eat', () => {
    expect(after(10, FOOD_CHAIN, at([0, 0.5, 0.5])).numbers).toEqual([0, 0, 0]);
  });

  it('keeps a rabbit going on grass, and eats into the grass', () => {
    const { numbers } = after(40, FOOD_CHAIN, at([0.8, 0.2, 0]));
    expect(numbers[1]).toBeGreaterThan(0.3);
    expect(numbers[0]).toBeLessThan(0.95);
  });

  it('lets a hunter bring its prey down', () => {
    const start = at([1, 0.6, 0.4]);
    const [, hunted] = nextYear(FOOD_CHAIN, start, GOOD_LAND).numbers;
    const [, spared] = nextYear(FOOD_CHAIN, at([1, 0.6, 0]), GOOD_LAND).numbers;
    expect(hunted).toBeLessThan(spared!);
  });

  it('clears out what is too scarce to breed', () => {
    expect(nextYear([madeUp()], at([TOO_FEW / 4]), GOOD_LAND).numbers).toEqual([0]);
  });

  it('gives a plant half its room without the pollinator it relies on', () => {
    const bee = madeUp({ kind: 'insect', eats: [0], helps: [0] });
    const flower = madeUp({ kind: 'flower' });
    const alone = after(40, [flower, bee], at([0.3, 0])).numbers[0]!;
    const helped = after(40, [flower, bee], at([0.3, 0.3])).numbers[0]!;
    expect(alone).toBeCloseTo(0.5, 1);
    expect(helped).toBeGreaterThan(alone + 0.2);
  });

  it('shades out grass under closed trees, but not shrubs', () => {
    const cast = [madeUp(), madeUp({ kind: 'shrub' })];
    const shaded = nextYear(cast, at([0.9, 0.9], { ...GOOD_LAND, shade: 1 }), GOOD_LAND);
    expect(shaded.numbers[0]).toBeLessThan(shaded.numbers[1]!);
  });

  it('builds soil and shade with trees, and loses them again without', () => {
    const bare = { soil: 0.3, water: 0.3, shade: 0 };
    const beaverish = madeUp({ kind: 'tree', gives: { water: 0.4 } });
    const grown = after(30, [beaverish], at([0.9], bare), bare);
    expect(grown.land.soil).toBeGreaterThan(0.4);
    expect(grown.land.water).toBeGreaterThan(0.6);
    expect(grown.land.shade).toBeGreaterThan(0.25);
    const emptied = after(60, [beaverish], at([0], grown.land), bare);
    expect(emptied.land.soil).toBeCloseTo(0.3, 2);
    expect(emptied.land.shade).toBe(0);
  });

  it('never leaves 0 to 1, whatever the valley', () => {
    for (const id of VALLEY_IDS) {
      const { cast, valley } = realTable(id);
      const { numbers, land } = after(50, cast, at(cast.map(() => 1)), valley.land);
      for (const value of [...numbers, ...Object.values(land)]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('what a species has', () => {
  it('fits the land by whatever it lacks most', () => {
    const wet = madeUp({ needs: { soil: 0.2, water: 0.8 } });
    expect(fitOf(wet, { soil: 1, water: 0.4, shade: 0 })).toMatchObject({ limit: 'water' });
    expect(fitOf(wet, { soil: 1, water: 0.1, shade: 0 }).fit).toBe(0);
    expect(fitOf(wet, GOOD_LAND).fit).toBe(1);
  });

  it('is fed by all its foods together', () => {
    const picky = madeUp({ kind: 'apex', eats: [0] });
    const broad = madeUp({ kind: 'apex', eats: [0, 1, 2] });
    expect(fedOf(picky, [0.6])).toBe(1);
    expect(fedOf(broad, [0.6, 0, 0])).toBeLessThan(0.5);
    expect(fedOf(broad, [0.6, 0.6, 0.6])).toBe(1);
  });
});

describe('standings', () => {
  const standingOf = (cast: readonly Species[], before: number[], now: Year) => standings(cast, at(before), now)[0];

  it('names what holds a species back', () => {
    const rabbit = { ...FOOD_CHAIN[1]!, eats: [1] };
    expect(standingOf([madeUp()], [0.5], at([0]))).toBe('gone');
    expect(standingOf([madeUp()], [COMMON], at([COMMON]))).toBe('thriving');
    expect(standingOf([madeUp()], [0.2], at([0.3]))).toBe('growing');
    expect(standingOf([madeUp()], [0.3], at([0.3]))).toBe('steady');
    expect(standingOf([madeUp({ needs: { water: 0.8 } })], [0.3], at([0.3], { ...GOOD_LAND, water: 0.3 }))).toBe(
      'water',
    );
    expect(standingOf([rabbit, madeUp()], [0.3, 0.1], at([0.3, 0.1]))).toBe('hungry');
    const grazer = madeUp({ kind: 'grazer', eats: [0] });
    expect(standingOf([madeUp(), grazer], [0.5, 1], at([0.4, 1]))).toBe('eaten');
  });
});

describe('chance', () => {
  it('repeats, and differs by what it is asked', () => {
    expect(hash('a', 1)).toBe(hash('a', 1));
    expect(chance(1, 2)).not.toBe(chance(1, 3));
    const rolls = Array.from({ length: 1000 }, (_item, index) => chance('roll', index));
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rolls)).toBeLessThan(1);
    expect(rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length).toBeCloseTo(0.5, 1);
  });

  it('picks by weight, and never what has none', () => {
    const items = [{ weight: 0 }, { weight: 1 }, { weight: 3 }];
    expect(weighted(items, 0)).toBe(items[1]);
    expect(weighted(items, 0.24)).toBe(items[1]);
    expect(weighted(items, 0.26)).toBe(items[2]);
    expect(weighted([], 0.5)).toBeUndefined();
  });
});

describe('the baked valleys', () => {
  it.each(VALLEYS.map(({ id }) => id))('%s only has species recorded nearby, and links that lead somewhere', (id) => {
    const { cast } = realTable(id);
    expect(cast.length).toBeLessThanOrEqual(26);
    cast.forEach(({ eats, helps, backing, records, kind }, place) => {
      expect(records).toBeGreaterThan(0);
      expect(backing).toHaveLength(eats.length);
      for (const other of [...eats, ...helps]) expect(cast[other]).toBeDefined();
      expect(eats).not.toContain(place);
      if (['grass', 'flower', 'shrub', 'tree'].includes(kind)) expect(eats).toEqual([]);
      else expect(eats.length).toBeGreaterThan(0);
    });
  });

  it('are laid out as a web with plants under what eats them', () => {
    const { cast } = realTable('lamar');
    const nodes = webNodes(cast);
    expect(nodes.map(({ place }) => place)).toEqual(cast.map((_species, place) => place));
    const links = webLinks(cast, nodes);
    expect(links).toHaveLength(cast.reduce((sum, { eats }) => sum + eats.length, 0));
    const [link] = links;
    expect(link!.eaten.y).toBeGreaterThan(link!.eater.y);
    expect(new Set(nodes.map(({ x, y }) => `${x} ${y}`)).size).toBe(cast.length);
  });
});
