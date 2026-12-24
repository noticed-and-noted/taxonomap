/** A game of Four of a Kind: the tiles picked, the guesses made and what they earned. */
import { computed, ref, type Ref } from 'vue';
import {
  boardAt,
  GROUP_SIZE,
  isSameGuess,
  judge,
  labelsOf,
  MAX_MISTAKES,
  resultText,
  seededRandom,
  shuffled,
  standingAfter,
  type Board,
} from '~/lib/play/four-of-a-kind';
import { recordFinished, savedGuesses, saveGuesses } from '~/stores/four-of-a-kind';

/** What a wrong guess is told. */
const VERDICT_TEXT = { close: 'So close: three of those go together.', wrong: 'Not a group.' };

/** What a board's guesses have found so far, and what is left to sort. */
function useProgress(board: Board, guesses: Ref<string[][]>, order: Ref<string[]>) {
  const standing = computed(() => standingAfter(board, guesses.value));
  const foundGroups = computed(() => standing.value.found.map((groupIndex) => board[groupIndex]!));
  const missedGroups = computed(() => board.filter((group) => !foundGroups.value.includes(group)));
  const openLabels = computed(() => {
    const found = labelsOf(foundGroups.value);
    return order.value.filter((label) => !found.includes(label));
  });
  const mistakesLeft = computed(() => MAX_MISTAKES - standing.value.mistakes);
  return { standing, foundGroups, missedGroups, openLabels, mistakesLeft };
}

/**
 * Plays a board.
 * @param boardNumber The board's number, from 1.
 * @param isTrial A board opened by its number, whose guesses and result aren't kept.
 */
export function useFourOfAKind(boardNumber: number, isTrial: boolean) {
  const board = boardAt(boardNumber);
  const order = ref(shuffled(labelsOf(board), seededRandom(boardNumber)));
  const picked = ref<string[]>([]);
  const guesses = ref<string[][]>(isTrial ? [] : savedGuesses(board, boardNumber));
  const message = ref('');

  const progress = useProgress(board, guesses, order);
  const { standing, foundGroups } = progress;
  const result = computed(() => resultText(board, boardNumber, guesses.value));

  function toggle(label: string) {
    message.value = '';
    if (picked.value.includes(label)) picked.value = picked.value.filter((other) => other !== label);
    else if (picked.value.length < GROUP_SIZE) picked.value = [...picked.value, label];
  }

  /** Keeps the guess and what it finished. */
  function keep() {
    if (isTrial) return;
    saveGuesses(boardNumber, guesses.value);
    if (standing.value.status !== 'playing') recordFinished(boardNumber, standing.value.status === 'won');
  }

  /** Makes the guess: true when it found a group. */
  function submit(): boolean {
    const guess = picked.value;
    if (guess.length !== GROUP_SIZE) return false;
    if (guesses.value.some((earlier) => isSameGuess(earlier, guess))) {
      message.value = 'You already tried those four.';
      return false;
    }
    guesses.value = [...guesses.value, guess];
    keep();
    const verdict = judge(board, guess);
    message.value = verdict === 'right' ? `Found: ${foundGroups.value.at(-1)!.title}.` : VERDICT_TEXT[verdict];
    if (verdict === 'right') picked.value = [];
    return verdict === 'right';
  }

  const clear = () => (picked.value = []);
  const shuffle = () => (order.value = shuffled(order.value));

  return { board, picked, guesses, message, result, ...progress, toggle, submit, clear, shuffle };
}
