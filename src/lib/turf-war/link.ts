/**
 * Turf War's links. There is no server, so a challenge travels whole in the link's fragment (which browsers never send
 * anywhere): the town's name, its five cards in order, and what each round is fought over. A result link carries both
 * sides. Anyone can edit a link, so everything read from one is checked.
 */
import { ROUNDS, type Battle, type Side } from './battle';
import { CONTEST_IDS, makeCard, MAX_SCORE, MIN_SCORE, type Card, type ContestId } from './cards';
import { GROUP_IDS } from './groups';
import { MAX_TOWN_NAME } from './towns';

/** Bumped when the format or the scoring changes, so an old link is refused rather than misread. */
const LINK_VERSION = '1';

const KEYS = { version: 'v', contests: 'o', home: 'a', homeCards: 'ac', away: 'b', awayCards: 'bc' } as const;

const CARD_SEPARATOR = '.';
const FIELD_SEPARATOR = '-';
const NUMBER_BASE = 36;

/** Stands for "no dated record" in a link, where every field is a number. */
const NO_YEAR = 0;
const MONTHS_IN_YEAR = 12;

/** A challenge, or a finished battle when `away` has played. */
export interface LinkedBattle {
  contests: ContestId[];
  home: Side;
  away?: Side;
}

/** A card's fields in the order a link lists them. */
function cardFields({ speciesKey, group, facts, scores }: Card): number[] {
  return [
    speciesKey,
    GROUP_IDS.indexOf(group),
    facts.localRecords,
    facts.worldRecords,
    facts.monthsSeen,
    facts.firstYear ?? NO_YEAR,
    scores.numbers,
    scores.stamina,
  ];
}

const CARD_FIELD_COUNT = 8;

function encodeCards(cards: readonly Card[]): string {
  const encoded = cards.map((card) =>
    cardFields(card)
      .map((field) => field.toString(NUMBER_BASE))
      .join(FIELD_SEPARATOR),
  );
  return encoded.join(CARD_SEPARATOR);
}

/** The link's fragment for a challenge (no `away`) or a finished battle. */
export function encodeBattle({ contests, home, away }: Omit<Battle, 'away'> & { away?: Side }): string {
  const params = new URLSearchParams({
    [KEYS.version]: LINK_VERSION,
    [KEYS.contests]: contests.map((contest) => CONTEST_IDS.indexOf(contest)).join(''),
    [KEYS.home]: home.town,
    [KEYS.homeCards]: encodeCards(home.cards),
  });
  if (away) {
    params.set(KEYS.away, away.town);
    params.set(KEYS.awayCards, encodeCards(away.cards));
  }
  return params.toString();
}

const isWithin = (value: number, low: number, high: number) => value >= low && value <= high;

/** A card from its part of a link, or null when any field is missing or out of range. */
function decodeCard(text: string): Card | null {
  const parts = text.split(FIELD_SEPARATOR);
  const areNumbers = parts.length === CARD_FIELD_COUNT && parts.every((part) => /^[0-9a-z]{1,8}$/.test(part));
  if (!areNumbers) return null;
  const fields = parts.map((part) => parseInt(part, NUMBER_BASE));
  const [speciesKey, groupIndex, localRecords, worldRecords, monthsSeen, firstYear, numbers, stamina] = fields as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const group = GROUP_IDS[groupIndex];
  const areScores = [numbers, stamina].every((score) => isWithin(score, MIN_SCORE, MAX_SCORE));
  if (!group || !areScores || speciesKey === 0 || monthsSeen > MONTHS_IN_YEAR) return null;
  const facts = { localRecords, worldRecords, monthsSeen, firstYear: firstYear === NO_YEAR ? null : firstYear };
  return makeCard({ speciesKey, group, facts, numbers, stamina });
}

/** A town and its five different cards, or null when they aren't that. */
function decodeSide(town: string | null, cardsText: string | null): Side | null {
  const name = town?.trim().slice(0, MAX_TOWN_NAME);
  if (!name || !cardsText) return null;
  const cards = cardsText.split(CARD_SEPARATOR).map(decodeCard);
  const found = cards.filter((card) => card !== null);
  const areDistinct = new Set(found.map((card) => card.speciesKey)).size === ROUNDS;
  return cards.length === ROUNDS && areDistinct ? { town: name, cards: found } : null;
}

/** The order the contests are fought in, or null unless each comes once. */
function decodeContests(text: string | null): ContestId[] | null {
  const contests = [...(text ?? '')].flatMap((digit) => CONTEST_IDS[Number(digit)] ?? []);
  return contests.length === ROUNDS && new Set(contests).size === ROUNDS ? contests : null;
}

/**
 * The battle in a link's fragment.
 * @returns undefined when the fragment holds no battle, null when it holds one that can't be read.
 */
export function decodeBattle(fragment: string): LinkedBattle | null | undefined {
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  if (!params.has(KEYS.homeCards)) return undefined;
  const contests = decodeContests(params.get(KEYS.contests));
  const home = decodeSide(params.get(KEYS.home), params.get(KEYS.homeCards));
  if (params.get(KEYS.version) !== LINK_VERSION || !contests || !home) return null;
  if (!params.has(KEYS.awayCards)) return { contests, home };
  const away = decodeSide(params.get(KEYS.away), params.get(KEYS.awayCards));
  return away && { contests, home, away };
}
