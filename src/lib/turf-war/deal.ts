/**
 * Deals a town's hand from GBIF: seven species recorded there, at least one from each group of wildlife that has any,
 * mixing the town's common species with its oddities. The hand depends only on the town and the day, so asking again
 * gives the same cards and nobody can fish for a better one.
 *
 * Requests, all to GBIF's GraphQL API: one for the species in every group (again for a wider circle where little is
 * recorded), then one for the cards' records worldwide and one for their months and years in the town.
 */
import {
  circleToWkt,
  monthCounts,
  speciesCountsBySearches,
  speciesDateCounts,
  type FacetCount,
  type OccurrenceFilter,
  type SpeciesDates,
} from '~/lib/gbif';
import { ROUNDS } from './battle';
import { CONTEST_IDS, makeCard, numbersScore, staminaScore, type Card, type ContestId } from './cards';
import { GROUP_IDS, GROUPS, type GroupId } from './groups';
import { pickOne, seededRandom, shuffled, type RandomSource } from './seed';
import type { Town } from './towns';

/** Cards in a hand: two more than are played, so there is something to leave out. */
export const HAND_SIZE = 7;

/** How far out from the town's centre records count, widening until there are enough species for a hand. */
const RADII_KM = [5, 10, 25, 50] as const;

/** Species asked for in each group, most recorded first. */
const POOL_SIZE = 200;

/** A species recorded once may be a slip; twice is a resident, or a repeat offender. */
const MIN_RECORDS = 2;

/** Humans are in GBIF too, and would win every round. */
const HUMAN_KEY = 2436436;

/** Wild sightings and specimens: no fossils, and nothing living in a zoo or a botanic garden. */
const WILD_RECORDS: OccurrenceFilter = {
  basisOfRecord: ['HUMAN_OBSERVATION', 'OBSERVATION', 'MACHINE_OBSERVATION', 'PRESERVED_SPECIMEN', 'OCCURRENCE'],
};

export interface Hand {
  town: Town;
  radiusKm: number;
  cards: Card[];
  /** The order the contests are fought in when this town sets the challenge. */
  contests: ContestId[];
}

/** A species that could be dealt. */
interface Candidate {
  speciesKey: number;
  group: GroupId;
  records: number;
}

/** Thrown when even the widest circle holds too few species for five rounds. */
export class TooFewSpeciesError extends Error {
  override readonly name: string = 'TooFewSpeciesError';
}

/** How far down its group's list, as shares of it, each kind of card is drawn from. */
const TIERS = {
  common: [0, 0.1],
  regular: [0.1, 0.5],
  oddity: [0.5, 1],
} as const satisfies Record<string, readonly [number, number]>;

/** The mix in every hand: commoners win on numbers and stamina, oddities on rarity. */
const TIER_MIX = ['common', 'common', 'common', 'regular', 'regular', 'oddity', 'oddity'] as const;

/** Most recorded first, then by key: GBIF may list ties in any order, which would change the day's hand. */
const byRecords = (first: Candidate, second: Candidate) =>
  second.records - first.records || first.speciesKey - second.speciesKey;

/** Each group's species recorded in an area, most recorded first. */
async function groupPools(area: OccurrenceFilter, signal: AbortSignal): Promise<Candidate[][]> {
  const filters = GROUP_IDS.map((group) => ({ ...area, taxonKeys: GROUPS[group].taxonKeys }));
  const counts = await speciesCountsBySearches(filters, POOL_SIZE, { signal });
  return GROUP_IDS.map((group, index) =>
    counts[index]!.map(({ name, count }) => ({ speciesKey: Number(name), group, records: count }))
      .filter(({ speciesKey, records }) => speciesKey !== HUMAN_KEY && records >= MIN_RECORDS)
      .sort(byRecords),
  );
}

/** A town's area and the species in it, for the smallest circle that holds a hand's worth (else the widest). */
async function townPools(town: Town, signal: AbortSignal) {
  let found: { radiusKm: number; area: OccurrenceFilter; pools: Candidate[][] } | undefined;
  for (const radiusKm of RADII_KM) {
    const area = { ...WILD_RECORDS, geometry: circleToWkt(town.lat, town.lng, radiusKm) };
    found = { radiusKm, area, pools: await groupPools(area, signal) };
    if (found.pools.flat().length >= HAND_SIZE) break;
  }
  return found!;
}

/** The part of a group's list a tier draws from: never empty, as the shares round outwards. */
function tierOf(pool: readonly Candidate[], tier: keyof typeof TIERS): readonly Candidate[] {
  const [from, to] = TIERS[tier];
  return pool.slice(Math.floor(pool.length * from), Math.ceil(pool.length * to));
}

/**
 * Picks a hand from the groups' lists: one from each group in turn (in a random order, starting again after the last)
 * until it is full or nothing is left.
 */
export function pickHand(pools: readonly (readonly Candidate[])[], random: RandomSource): Candidate[] {
  const tiers = shuffled(TIER_MIX, random);
  let left = shuffled(pools, random).filter((pool) => pool.length > 0);
  const hand: Candidate[] = [];
  while (left.length && hand.length < HAND_SIZE) {
    const [pool, ...others] = left as [readonly Candidate[], ...(readonly Candidate[])[]];
    const card = pickOne(tierOf(pool, tiers[hand.length]!), random)!;
    hand.push(card);
    const rest = pool.filter((candidate) => candidate !== card);
    left = rest.length ? [...others, rest] : others;
  }
  return hand;
}

/** The earliest year in a facet, or null when no record is dated. */
function firstYearOf(years: readonly FacetCount[]): number | null {
  return years.length ? Math.min(...years.map((year) => Number(year.name))) : null;
}

/** Each species' records worldwide. */
async function worldCounts(keys: readonly number[], signal: AbortSignal): Promise<Map<number, number>> {
  const [counts] = await speciesCountsBySearches([{ speciesKeys: keys }], keys.length, { signal });
  return new Map(counts!.map(({ name, count }) => [Number(name), count]));
}

/** Everything a card's scores need besides its records in the town. */
interface TownContext {
  /** Records of the town's most recorded species. */
  peakRecords: number;
  worldRecords: ReadonlyMap<number, number>;
  dates: ReadonlyMap<number, SpeciesDates>;
}

/** A dealt species as a card. */
function cardFor({ speciesKey, group, records }: Candidate, context: TownContext): Card {
  const { months, years } = context.dates.get(speciesKey) ?? { months: [], years: [] };
  const monthly = monthCounts(months);
  const facts = {
    localRecords: records,
    worldRecords: context.worldRecords.get(speciesKey) ?? records,
    monthsSeen: monthly.filter((count) => count > 0).length,
    firstYear: firstYearOf(years),
  };
  const numbers = numbersScore(records, context.peakRecords);
  return makeCard({ speciesKey, group, facts, numbers, stamina: staminaScore(monthly) });
}

/**
 * A town's hand for a day.
 * @param day YYYY-MM-DD; the hand changes with it.
 * @throws TooFewSpeciesError when too little is recorded around the town, and the GBIF client's errors.
 */
export async function dealHand(town: Town, day: string, signal: AbortSignal): Promise<Hand> {
  const { radiusKm, area, pools } = await townPools(town, signal);
  const random = seededRandom(`${day}/${town.lat}/${town.lng}`);
  const picked = pickHand(pools, random);
  if (picked.length < ROUNDS) throw new TooFewSpeciesError();

  const contests = shuffled(CONTEST_IDS, random);
  const keys = picked.map((candidate) => candidate.speciesKey);
  const [worldRecords, dates] = await Promise.all([
    worldCounts(keys, signal),
    speciesDateCounts(keys, area, { signal }),
  ]);
  const peakRecords = Math.max(...pools.flat().map((candidate) => candidate.records));
  const cards = picked.map((candidate) => cardFor(candidate, { peakRecords, worldRecords, dates }));
  return { town, radiusKm, cards, contests };
}
