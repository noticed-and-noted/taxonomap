/** Range Reveal's result to paste: a square a turn, warmer the closer it came, with nothing that names the species. */
import { gameStatus, MAX_GUESSES, NOTHING_SHARED, type Guess } from './guess';

/** From nothing shared, through kingdom to genus, to the answer. */
const SQUARES = ['⬛', '⬜', '🟦', '🟨', '🟧', '🟥', '🟪', '🟩'];

/** A game as text to share. */
export function resultText(puzzleNumber: number, guesses: readonly Guess[], link: string): string {
  const score = gameStatus(guesses) === 'won' ? guesses.length : 'X';
  const squares = guesses.map(({ closeness }) => SQUARES[closeness - NOTHING_SHARED]).join('');
  return `Range Reveal ${puzzleNumber}: ${score}/${MAX_GUESSES}\n${squares}\n${link}`;
}
