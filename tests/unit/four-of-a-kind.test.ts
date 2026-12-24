import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  boardAt,
  boardNumberOn,
  BOARDS,
  countSolutions,
  fullName,
  GROUP_SIZE,
  isSameGuess,
  judge,
  labelsOf,
  resultText,
  seededRandom,
  shuffled,
  standingAfter,
  type Board,
} from '~/lib/play/four-of-a-kind';
import { memoryStorage } from './helpers/storage';

const board = BOARDS[0]!;
const answers = (from: Board) => from.map((group) => group.tiles.map((tile) => tile.label));
const [first, second, third, fourth] = answers(board) as [string[], string[], string[], string[]];
/** Three of the first group and one of the second. */
const close = [...first.slice(0, 3), second[0]!];
/** Two of each of two groups. */
const wrong = [...first.slice(0, 2), ...second.slice(0, 2)];

describe('the boards', () => {
  it.each(BOARDS.map((each, index) => [index + 1, each] as const))('board %i is fair', (_number, each) => {
    const labels = labelsOf(each);
    expect(each).toHaveLength(GROUP_SIZE);
    expect(each.every((group) => group.tiles.length === GROUP_SIZE)).toBe(true);
    expect(new Set(labels).size).toBe(GROUP_SIZE * GROUP_SIZE);
    expect(new Set(each.map((group) => group.title)).size).toBe(GROUP_SIZE);
    for (const group of each) {
      const own = group.tiles.map((tile) => tile.label);
      for (const label of group.alsoFits ?? []) {
        expect(labels).toContain(label);
        expect(own).not.toContain(label);
      }
    }
    expect(countSolutions(each)).toBe(1);
  });

  it('spots a board with two answers', () => {
    const [ducks, ...others] = board;
    const swap = { ...ducks!, alsoFits: [second[0]!] };
    const other = { ...others[0]!, alsoFits: [first[0]!] };
    expect(countSolutions([swap, other, ...others.slice(1)])).toBe(2);
  });

  it('gives each day the next one, and starts again after the last', () => {
    expect(boardNumberOn(new Date(2026, 11, 24, 23, 59))).toBe(1);
    expect(boardNumberOn(new Date(2026, 11, 25))).toBe(2);
    expect(boardNumberOn(new Date(2027, 5, 1))).toBe(160);
    expect(boardNumberOn(new Date(2026, 0, 1))).toBe(1);
    expect(boardAt(1)).toBe(board);
    expect(boardAt(BOARDS.length + 2)).toBe(BOARDS[1]);
  });
});

describe('the rules', () => {
  it('names a tile in full', () => {
    expect(fullName({ key: 1, label: 'Fox', name: 'Fox Moth' })).toBe('Fox Moth');
    expect(fullName({ key: 1, label: 'Koala' })).toBe('Koala');
  });

  it('judges a guess', () => {
    expect(judge(board, first)).toBe('right');
    expect(judge(board, close)).toBe('close');
    expect(judge(board, wrong)).toBe('wrong');
  });

  it('follows a game to a win or four mistakes', () => {
    expect(standingAfter(board, [])).toEqual({ found: [], mistakes: 0, status: 'playing' });
    expect(standingAfter(board, [second, close, first])).toEqual({ found: [1, 0], mistakes: 1, status: 'playing' });
    expect(standingAfter(board, [first, second, third, fourth]).status).toBe('won');
    expect(standingAfter(board, [wrong, wrong, close, close]).status).toBe('lost');
  });

  it('knows a guess made before, in any order', () => {
    expect(isSameGuess(first, [...first].reverse())).toBe(true);
    expect(isSameGuess(first, close)).toBe(false);
    expect(isSameGuess(first, first.slice(1))).toBe(false);
  });

  it('shuffles the same way for the same seed', () => {
    const labels = labelsOf(board);
    const order = shuffled(labels, seededRandom(3));
    expect(order).toEqual(shuffled(labels, seededRandom(3)));
    expect(order).not.toEqual(labels);
    expect([...order].sort()).toEqual([...labels].sort());
    expect(shuffled(labels)).toHaveLength(labels.length);
  });

  it('writes a result that names no species', () => {
    expect(resultText(board, 7, [close, first])).toBe('Taxonomap Four of a Kind #7\n🌿🌿🌿🐾\n🌿🌿🌿🌿');
  });
});

describe('a game', () => {
  let storage: Storage;
  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllGlobals());

  const open = async (boardNumber = 1, isTrial = false) => {
    const { useFourOfAKind } = await import('~/composables/useFourOfAKind');
    return useFourOfAKind(boardNumber, isTrial);
  };
  const record = async () => (await import('~/stores/four-of-a-kind')).$playRecord.get();
  type Game = Awaited<ReturnType<typeof open>>;
  const guess = (game: Game, labels: readonly string[]) => {
    game.clear();
    labels.forEach(game.toggle);
    return game.submit();
  };

  it('picks up to four tiles, and puts them back', async () => {
    const game = await open();
    expect(game.submit()).toBe(false);
    [...first, second[0]!].forEach(game.toggle);
    expect(game.picked.value).toEqual(first);
    game.toggle(first[0]!);
    expect(game.picked.value).toEqual(first.slice(1));
  });

  it('is won by finding every group, and keeps the streak', async () => {
    const game = await open();
    expect(guess(game, first)).toBe(true);
    expect(game.message.value).toBe('Found: Invasive in Britain.');
    expect(game.openLabels.value).toHaveLength(12);
    game.shuffle();
    expect(game.openLabels.value).toHaveLength(12);
    [second, third, fourth].forEach((labels) => guess(game, labels));
    expect(game.standing.value.status).toBe('won');
    expect(game.missedGroups.value).toEqual([]);
    expect(game.result.value.split('\n')).toHaveLength(5);
    expect(await record()).toEqual({ lastBoard: 1, streak: 1, played: 1, solved: 1 });
  });

  it('says how a wrong guess did, and takes no mistake for a repeat', async () => {
    const game = await open();
    guess(game, close);
    expect(game.message.value).toMatch(/three of those/);
    guess(game, [...close].reverse());
    expect(game.message.value).toMatch(/already tried/);
    expect(game.mistakesLeft.value).toBe(3);
    guess(game, wrong);
    expect(game.message.value).toBe('Not a group.');
  });

  it('is lost at four mistakes, and still counts as played', async () => {
    const game = await open();
    for (const label of second) guess(game, [...first.slice(0, 3), label]);
    expect(game.standing.value.status).toBe('lost');
    expect(game.missedGroups.value).toHaveLength(4);
    expect(await record()).toEqual({ lastBoard: 1, streak: 1, played: 1, solved: 0 });
  });

  it('carries on after a reload', async () => {
    guess(await open(), first);
    vi.resetModules();
    expect((await open()).foundGroups.value).toHaveLength(1);
    expect((await open(2)).foundGroups.value).toEqual([]);
  });

  it('keeps nothing of a trial board', async () => {
    const game = await open(1, true);
    answers(board).forEach((labels) => guess(game, labels));
    expect(game.standing.value.status).toBe('won');
    expect(storage).toHaveLength(0);
  });

  it('allows a streak one missed day, and counts a board once', async () => {
    const { $playRecord, recordFinished } = await import('~/stores/four-of-a-kind');
    recordFinished(1, true);
    recordFinished(1, true);
    recordFinished(3, false);
    expect($playRecord.get()).toEqual({ lastBoard: 3, streak: 2, played: 2, solved: 1 });
    recordFinished(6, true);
    expect($playRecord.get().streak).toBe(1);
    vi.resetModules();
    expect(await record()).toEqual({ lastBoard: 6, streak: 1, played: 3, solved: 2 });
  });

  it('ignores saved guesses that no longer fit the board', async () => {
    const { savedGuesses } = await import('~/stores/four-of-a-kind');
    for (const guesses of ['x', [first, ['Dodo', ...first.slice(1)]], [first.slice(1)], ['x']]) {
      storage.setItem('four-of-a-kind-game', JSON.stringify({ boardNumber: 1, guesses }));
      expect(savedGuesses(board, 1)).toEqual([]);
    }
  });

  it('plays on without storage', async () => {
    vi.stubGlobal('localStorage', undefined);
    const game = await open();
    expect(guess(game, first)).toBe(true);
  });

  it('reads the board to try from its link', async () => {
    const { $trialBoard } = await import('~/stores/four-of-a-kind');
    const { syncFromUrl } = await import('~/stores/url-sync');
    syncFromUrl('board=12');
    expect($trialBoard.get()).toBe(12);
    syncFromUrl('board=0');
    expect($trialBoard.get()).toBeNull();
  });
});
