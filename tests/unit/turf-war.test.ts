/** Turf War's rules, cards, seeds, towns, links and words. */
import { memoryStorage } from './helpers/storage';
import { bestLineup, bestRound, FOOD_CHAIN_BONUS, playRound, playRounds, tally } from '~/lib/turf-war/battle';
import {
  CONTEST_IDS,
  makeCard,
  numbersScore,
  staminaScore,
  type Card,
  type CardFacts,
  type ContestId,
} from '~/lib/turf-war/cards';
import { GROUP_IDS, preyOf, type GroupId } from '~/lib/turf-war/groups';
import { decodeBattle, encodeBattle } from '~/lib/turf-war/link';
import { localDay, pickOne, seededRandom, shuffled } from '~/lib/turf-war/seed';
import { asTown, MAX_TOWN_NAME, rememberedTown, rememberTown } from '~/lib/turf-war/towns';
import { bragLine, challengeWords, resultHeadline, resultWords } from '~/lib/turf-war/words';

const FACTS: CardFacts = { localRecords: 40, worldRecords: 90_000, monthsSeen: 7, firstYear: 1950 };

const card = (speciesKey: number, group: GroupId = 'birds', numbers = 50, facts: Partial<CardFacts> = {}): Card =>
  makeCard({ speciesKey, group, facts: { ...FACTS, ...facts }, numbers, stamina: 50 });

const cards = (from: number, numbers = 50) => GROUP_IDS.map((_group, index) => card(from + index, 'birds', numbers));
const CONTESTS_IN_ORDER: ContestId[] = [...CONTEST_IDS];
const HOME = { town: 'Whitby', cards: cards(1, 80) };
const AWAY = { town: 'Stoke & Co', cards: cards(11, 20) };

describe('scores', () => {
  it('ranks numbers against the town’s most recorded species', () => {
    expect(numbersScore(1000, 1000)).toBe(99);
    expect(numbersScore(1, 1000)).toBe(1);
    expect(numbersScore(31, 1000)).toBeGreaterThan(45);
    expect(numbersScore(1, 1)).toBe(1);
  });

  it('ranks stamina by how evenly the months are filled', () => {
    expect(staminaScore(Array<number>(12).fill(5))).toBe(99);
    expect(staminaScore([9, 0, 0])).toBe(8);
    expect(staminaScore([0, 0])).toBe(1);
  });

  it('ranks rarity and heritage from the facts, and averages the four', () => {
    const common = card(1, 'birds', 50, { worldRecords: 40_000_000, firstYear: 2027 }).scores;
    const rare = card(1, 'birds', 50, { worldRecords: 5, firstYear: 1700 }).scores;
    expect(common).toMatchObject({ rarity: 1, heritage: 1, allround: 26 });
    expect(rare).toMatchObject({ rarity: 99, heritage: 99, allround: 75 });
    expect(card(1, 'birds', 50, { firstYear: null }).scores.heritage).toBe(1);
  });
});

describe('battles', () => {
  it('goes round the food chain and back to the start', () => {
    expect(GROUP_IDS.map(preyOf)).toEqual(['bugs', 'fungi', 'plants', 'beasts', 'birds']);
  });

  it.each([
    ['birds', 'bugs', 'home'],
    ['birds', 'beasts', 'away'],
    ['birds', 'plants', 'draw'],
  ] as const)('gives the food chain’s points for %s against %s to %s', (home, away, winner) => {
    const round = playRound('numbers', card(1, home), card(2, away));
    expect(round).toMatchObject({ bonus: winner, winner });
    expect(round.homeScore).toBe(50 + (winner === 'home' ? FOOD_CHAIN_BONUS : 0));
    expect(round.awayScore).toBe(50 + (winner === 'away' ? FOOD_CHAIN_BONUS : 0));
  });

  it('plays only the rounds both sides have a card in, and counts the wins', () => {
    const rounds = playRounds({
      contests: CONTESTS_IN_ORDER,
      home: HOME,
      away: { ...AWAY, cards: AWAY.cards.slice(0, 2) },
    });
    expect(rounds.map((round) => round.contest)).toEqual(['numbers', 'rarity']);
    expect(tally(rounds)).toEqual({ home: 1, away: 0, winner: 'home' });
  });

  it('finds the most one-sided round of a side', () => {
    const rounds = [
      playRound('numbers', card(1, 'birds', 60), card(2)),
      playRound('numbers', card(3, 'birds', 90), card(4)),
    ];
    expect(bestRound(rounds, 'home')?.home.speciesKey).toBe(3);
    expect(bestRound(rounds, 'away')).toBeUndefined();
  });

  it('lines a hand up for the highest total', () => {
    const strong = card(1, 'birds', 90);
    const old = card(2, 'birds', 85, { firstYear: 1800 });
    expect(bestLineup([old, strong], ['numbers', 'heritage'])).toEqual([strong, old]);
  });
});

describe('seeds', () => {
  it('repeats for the same text and differs for another', () => {
    const numbersFrom = (seed: string) => Array.from({ length: 5 }, seededRandom(seed));
    expect(numbersFrom('2026-12-24/1/2')).toEqual(numbersFrom('2026-12-24/1/2'));
    expect(numbersFrom('2026-12-24/1/2')).not.toEqual(numbersFrom('2026-12-25/1/2'));
    expect(numbersFrom('any').every((number) => number >= 0 && number < 1)).toBe(true);
  });

  it('shuffles without losing anything, and picks from what there is', () => {
    const items = [1, 2, 3, 4, 5];
    expect(shuffled(items, seededRandom('x')).toSorted()).toEqual(items);
    expect(items).toContain(pickOne(items, seededRandom('x')));
    expect(pickOne([], seededRandom('x'))).toBeUndefined();
  });

  it('writes the viewer’s own date', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('towns', () => {
  it('rounds the position and cuts a long name', () => {
    const town = asTown({ name: 'x'.repeat(99), lat: 54.48612, lng: -0.61349 });
    expect(town).toEqual({ name: 'x'.repeat(MAX_TOWN_NAME), lat: 54.49, lng: -0.61 });
  });

  it('remembers the last town, and nothing it can’t read', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    expect(rememberedTown()).toBeNull();
    rememberTown({ name: 'Whitby', lat: 1, lng: 2 });
    expect(rememberedTown()).toEqual({ name: 'Whitby', lat: 1, lng: 2 });
    localStorage.setItem('turf-war-town', '{"name":"Whitby"}');
    expect(rememberedTown()).toBeNull();
  });

  it('does without storage when it is blocked', () => {
    const refuse = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    expect(rememberedTown()).toBeNull();
    expect(() => rememberTown({ name: 'Whitby', lat: 1, lng: 2 })).not.toThrow();
  });
});

describe('links', () => {
  const contests: ContestId[] = ['rarity', 'numbers', 'allround', 'stamina', 'heritage'];

  it('carries a challenge, and a finished battle, there and back', () => {
    const undated = { ...HOME, cards: [card(9, 'fungi', 1, { firstYear: null }), ...HOME.cards.slice(1)] };
    expect(decodeBattle(`#${encodeBattle({ contests, home: undated })}`)).toEqual({ contests, home: undated });
    expect(decodeBattle(encodeBattle({ contests, home: HOME, away: AWAY }))).toEqual({
      contests,
      home: HOME,
      away: AWAY,
    });
  });

  it('tells a page with no battle from one with a broken battle', () => {
    expect(decodeBattle('')).toBeUndefined();
    expect(decodeBattle('#main')).toBeUndefined();
    expect(decodeBattle('#ac=1')).toBeNull();
  });

  it.each<[string, (params: URLSearchParams) => void]>([
    ['another version', (params) => params.set('v', '0')],
    ['a repeated contest', (params) => params.set('o', '00123')],
    ['a missing contest', (params) => params.set('o', '0129')],
    ['a blank town', (params) => params.set('a', ' ')],
    ['too few cards', (params) => params.set('ac', params.get('ac')!.split('.').slice(1).join('.'))],
    ['a repeated card', (params) => params.set('ac', Array(5).fill(params.get('ac')!.split('.')[0]).join('.'))],
    ['a card that isn’t numbers', (params) => params.set('ac', params.get('ac')!.replace('-', '-?'))],
    ['an unknown group', (params) => params.set('ac', params.get('ac')!.replace('1-0', '1-9'))],
    ['a score off the scale', (params) => params.set('ac', params.get('ac')!.replace(/\w+$/, 'zz'))],
    ['an away side without its cards', (params) => params.set('bc', '1')],
  ])('refuses a link with %s', (_what, damage) => {
    const params = new URLSearchParams(encodeBattle({ contests, home: HOME, away: AWAY }));
    damage(params);
    expect(decodeBattle(params.toString())).toBeNull();
  });
});

describe('words', () => {
  const battle = { contests: CONTESTS_IN_ORDER, home: HOME, away: AWAY };
  const nameOf = (speciesKey: number) => `Species ${speciesKey}`;

  it('names the town in a challenge', () => {
    expect(challengeWords('Whitby')).toContain('Whitby’s wildlife');
  });

  it('sums up a win for either side with its best round', () => {
    const rounds = playRounds(battle);
    const score = tally(rounds);
    const brag = bragLine(rounds, score.winner, nameOf);
    expect(resultHeadline(battle, score)).toBe('Whitby takes the turf');
    expect(brag).toBe('Species 1 flattened Species 11, 80 to 20');
    expect(resultWords(battle, rounds, score, brag)).toBe(
      '⚔️ Turf War: Whitby 2–0 Stoke & Co\n🟩⬜⬜⬜🟩 (🟩 Whitby, 🟨 Stoke & Co)\nSpecies 1 flattened Species 11, 80 to 20',
    );

    const swapped = { ...battle, home: AWAY, away: HOME };
    const swappedRounds = playRounds(swapped);
    expect(resultHeadline(swapped, tally(swappedRounds))).toBe('Whitby takes the turf');
    expect(bragLine(swappedRounds, 'away', nameOf)).toBe('Species 1 flattened Species 11, 80 to 20');
  });

  it('has no one to brag about after a draw', () => {
    const drawn = { ...battle, away: { town: 'Hull', cards: HOME.cards } };
    const score = tally(playRounds(drawn));
    expect(resultHeadline(drawn, score)).toBe('Whitby and Hull fight to a standstill');
    expect(bragLine(playRounds(drawn), score.winner, nameOf)).toBe('');
    expect(resultWords(drawn, playRounds(drawn), score, '')).not.toMatch(/\n$/);
  });
});
