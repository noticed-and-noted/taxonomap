/** What Turf War says when it is shared: a challenge, or a result as a row of squares. */
import { bestRound, type Battle, type Round, type Tally, type Winner } from './battle';

const SQUARES: Record<Winner, string> = { home: '🟩', away: '🟨', draw: '⬜' };

/** The invitation sent with a challenge link. */
export function challengeWords(town: string): string {
  return `⚔️ Turf War: ${town}’s wildlife has picked a fight. Five cards are face down. Can your town beat them?`;
}

/** The headline over a finished battle. */
export function resultHeadline({ home, away }: Battle, { winner }: Tally): string {
  if (winner === 'draw') return `${home.town} and ${away.town} fight to a standstill`;
  return winner === 'home' ? `${home.town} takes the turf` : `${away.town} takes the turf`;
}

/** The winner's most one-sided round, in words: "Grey Seal flattened Cassowary, 91 to 12"; empty after a draw. */
export function bragLine(rounds: readonly Round[], winner: Winner, nameOf: (speciesKey: number) => string): string {
  const round = winner === 'draw' ? undefined : bestRound(rounds, winner);
  if (!round) return '';
  const { home, away, homeScore, awayScore } = round;
  const [victor, loser] = winner === 'home' ? [home, away] : [away, home];
  const [high, low] = [Math.max(homeScore, awayScore), Math.min(homeScore, awayScore)];
  return `${nameOf(victor.speciesKey)} flattened ${nameOf(loser.speciesKey)}, ${high} to ${low}`;
}

/** The text shared with a result link: the score, the rounds as squares, and the best moment. */
export function resultWords(battle: Battle, rounds: readonly Round[], score: Tally, brag: string): string {
  const lines = [
    `⚔️ Turf War: ${battle.home.town} ${score.home}–${score.away} ${battle.away.town}`,
    `${rounds.map((round) => SQUARES[round.winner]).join('')} (${SQUARES.home} ${battle.home.town}, ${SQUARES.away} ${battle.away.town})`,
    brag,
  ];
  return lines.filter(Boolean).join('\n');
}
