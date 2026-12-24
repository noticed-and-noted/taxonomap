/** Turf War's rules: who wins a round, who wins the battle, and the line-up a rival town plays. */
import { CONTEST_IDS, type Card, type ContestId } from './cards';
import { preyOf } from './groups';

/** Rounds in a battle, one per contest. */
export const ROUNDS = CONTEST_IDS.length;

/** Points a card gains when it beats the other's group in the food chain. */
export const FOOD_CHAIN_BONUS = 15;

/** Who took a round or a battle: the town that set the challenge (the home side), the one answering it, or neither. */
export type Winner = 'home' | 'away' | 'draw';

/** A town and the five cards it plays, one per round. */
export interface Side {
  town: string;
  cards: Card[];
}

export interface Battle {
  /** What each round is fought over, in order. */
  contests: readonly ContestId[];
  home: Side;
  away: Side;
}

export interface Round {
  contest: ContestId;
  home: Card;
  away: Card;
  /** Each side's score with any food-chain bonus. */
  homeScore: number;
  awayScore: number;
  /** The side the food chain favours. */
  bonus: Winner;
  winner: Winner;
}

/** The side with more points. */
function leader(home: number, away: number): Winner {
  if (home === away) return 'draw';
  return home > away ? 'home' : 'away';
}

/** The side whose card beats the other's in the food chain. */
function chainFavours(home: Card, away: Card): Winner {
  if (preyOf(home.group) === away.group) return 'home';
  return preyOf(away.group) === home.group ? 'away' : 'draw';
}

/** One round: the contest's scores, plus the food chain's bonus, and who that leaves ahead. */
export function playRound(contest: ContestId, home: Card, away: Card): Round {
  const bonus = chainFavours(home, away);
  const homeScore = home.scores[contest] + (bonus === 'home' ? FOOD_CHAIN_BONUS : 0);
  const awayScore = away.scores[contest] + (bonus === 'away' ? FOOD_CHAIN_BONUS : 0);
  return { contest, home, away, homeScore, awayScore, bonus, winner: leader(homeScore, awayScore) };
}

/** The rounds of a battle that both sides have played a card in. */
export function playRounds({ contests, home, away }: Battle): Round[] {
  return contests.flatMap((contest, index) => {
    const homeCard = home.cards[index];
    const awayCard = away.cards[index];
    return homeCard && awayCard ? [playRound(contest, homeCard, awayCard)] : [];
  });
}

export interface Tally {
  home: number;
  away: number;
  winner: Winner;
}

/** Rounds won by each side, and who that puts ahead. */
export function tally(rounds: readonly Round[]): Tally {
  const wonBy = (side: Winner) => rounds.filter((round) => round.winner === side).length;
  const [home, away] = [wonBy('home'), wonBy('away')];
  return { home, away, winner: leader(home, away) };
}

/** The round won by the most points, the one worth bragging about; undefined when `side` won none. */
export function bestRound(rounds: readonly Round[], side: 'home' | 'away'): Round | undefined {
  const margin = (round: Round) => Math.abs(round.homeScore - round.awayScore);
  return rounds.filter((round) => round.winner === side).sort((first, second) => margin(second) - margin(first))[0];
}

/**
 * The strongest line-up a hand can play without knowing the other side's: the one with the highest total score.
 * Tries every order, which is quick for a hand this small (2,520 for seven cards).
 */
export function bestLineup(hand: readonly Card[], contests: readonly ContestId[]): Card[] {
  const [contest, ...rest] = contests;
  if (contest === undefined) return [];
  let best: Card[] = [];
  let bestTotal = -1;
  for (const card of hand) {
    const lineup = [
      card,
      ...bestLineup(
        hand.filter((other) => other !== card),
        rest,
      ),
    ];
    const total = lineupTotal(lineup, contests);
    if (total > bestTotal) [best, bestTotal] = [lineup, total];
  }
  return best;
}

/** The points a line-up scores before any food-chain bonus. */
function lineupTotal(lineup: readonly Card[], contests: readonly ContestId[]): number {
  return lineup.reduce((sum, card, index) => sum + card.scores[contests[index]!], 0);
}
