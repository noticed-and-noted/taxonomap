/** Turf War's cards: a species recorded in a town, the facts GBIF holds about it there, and its scores from them. */
import type { GroupId } from './groups';

/** What the five rounds are fought over. */
export const CONTEST_IDS = ['numbers', 'rarity', 'stamina', 'heritage', 'allround'] as const;

export type ContestId = (typeof CONTEST_IDS)[number];

export interface Contest {
  label: string;
  /** What wins it, in a few words. */
  rule: string;
}

export const CONTESTS: Readonly<Record<ContestId, Contest>> = {
  numbers: { label: 'Numbers', rule: 'Common for its town' },
  rarity: { label: 'Rarity', rule: 'Fewest records worldwide' },
  stamina: { label: 'Stamina', rule: 'Seen all year round' },
  heritage: { label: 'Heritage', rule: 'On the books the longest' },
  allround: { label: 'All-rounder', rule: 'Best average of the four' },
};

/** What GBIF's records say about a species in a town. */
export interface CardFacts {
  /** Records of it in the town. */
  localRecords: number;
  /** Records of it everywhere. */
  worldRecords: number;
  /** How many of the twelve months it has been recorded in, in the town. */
  monthsSeen: number;
  /** The first year it was recorded in the town; null when no record is dated. */
  firstYear: number | null;
}

export interface Card {
  speciesKey: number;
  group: GroupId;
  facts: CardFacts;
  /** 1 to 99 in every contest. */
  scores: Record<ContestId, number>;
}

/** A card before its scores that follow from its facts alone. */
export interface CardSeed extends Pick<Card, 'speciesKey' | 'group' | 'facts'> {
  /** These two need more than the facts (the town's busiest species, each month's records), so they are worked out first. */
  numbers: number;
  stamina: number;
}

export const MIN_SCORE = 1;
export const MAX_SCORE = 99;

/** A share from 0 to 1 as a score. */
export function toScore(share: number): number {
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Math.round(share * MAX_SCORE)));
}

/** How common a species is in its town: its records against the town's most recorded species, on a log scale. */
export function numbersScore(localRecords: number, peakRecords: number): number {
  if (peakRecords <= 1) return MIN_SCORE;
  return toScore(Math.log(Math.max(1, localRecords)) / Math.log(peakRecords));
}

/** Species with this many records worldwide (as powers of ten) or more score lowest for rarity, and the fewest highest. */
const COMMONEST_LOG = 7.5;
const RAREST_LOG = 1.5;

/** How few records a species has worldwide, on a log scale. */
function rarityScore(worldRecords: number): number {
  return toScore((COMMONEST_LOG - Math.log10(Math.max(1, worldRecords))) / (COMMONEST_LOG - RAREST_LOG));
}

const MONTHS_IN_YEAR = 12;

/**
 * How evenly a species' records spread over the year: 99 for the same number every month, 8 for one month only.
 * It is the exponent of the months' entropy, which reads as "how many months' worth".
 */
export function staminaScore(monthlyRecords: readonly number[]): number {
  const total = monthlyRecords.reduce((sum, records) => sum + records, 0);
  if (total === 0) return MIN_SCORE;
  const shares = monthlyRecords.filter((records) => records > 0).map((records) => records / total);
  const entropy = -shares.reduce((sum, share) => sum + share * Math.log(share), 0);
  return toScore(Math.exp(entropy) / MONTHS_IN_YEAR);
}

/**
 * Heritage counts back from a fixed year, not today, so an old challenge link never changes its result.
 * The square root spreads out recent decades, where most first records are.
 */
const HERITAGE_NEWEST_YEAR = 2027;
const HERITAGE_SPAN_YEARS = 200;

/** How long ago a species was first recorded in its town. */
function heritageScore(firstYear: number | null): number {
  if (firstYear === null) return MIN_SCORE;
  return toScore(Math.sqrt(Math.max(0, HERITAGE_NEWEST_YEAR - firstYear) / HERITAGE_SPAN_YEARS));
}

/** A card with all its scores. */
export function makeCard({ speciesKey, group, facts, numbers, stamina }: CardSeed): Card {
  const rarity = rarityScore(facts.worldRecords);
  const heritage = heritageScore(facts.firstYear);
  const four = [numbers, rarity, stamina, heritage];
  const allround = Math.round(four.reduce((sum, score) => sum + score, 0) / four.length);
  return { speciesKey, group, facts, scores: { numbers, rarity, stamina, heritage, allround } };
}
