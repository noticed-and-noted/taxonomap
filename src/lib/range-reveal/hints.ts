/** Range Reveal's hints: each turn that misses opens the next, from where and when it is recorded to its photo. */
import type { IconName } from '~/components/atoms/UiIcon.vue';
import { countryName, MONTH_NAMES, percent } from '~/lib/format';
import type { Guess } from './guess';
import { LINEAGE_RANKS, type LineageGroup, type Puzzle } from './puzzles';

/** A hint's words. The photo's are its caption, as the picture itself is looked up when it is due. */
export interface Hint {
  id: 'where' | 'when' | 'group' | 'letters' | 'photo';
  icon: IconName;
  title: string;
  text: string;
}

/** Countries with less than this share of the records say little. */
const MIN_COUNTRY_SHARE = 0.05;
/** The turns taken before the group hint opens: it goes one rank closer than the best of them. */
const TURNS_BEFORE_GROUP = 3;
const CLASS_RANK = LINEAGE_RANKS.indexOf('class');
const FAMILY_RANK = LINEAGE_RANKS.indexOf('family');

const LIST_FORMAT = new Intl.ListFormat('en-GB', { type: 'conjunction' });

function whereText({ countries }: Puzzle): string {
  const told = countries.filter(([, share]) => share >= MIN_COUNTRY_SHARE);
  const shares = told.map(([code, share]) => `${countryName(code)} (${percent(share)})`);
  return `Recorded most in ${LIST_FORMAT.format(shares)}.`;
}

function whenText({ month, monthShare }: Puzzle): string {
  return `${percent(monthShare)} of its records are from ${MONTH_NAMES[month - 1]}, its busiest month.`;
}

/** The group the hint gives: one rank closer than the first turns found, from the class down to the family. */
export function hintedGroup({ lineage }: Puzzle, guesses: readonly Guess[]): NonNullable<LineageGroup> {
  const best = Math.max(...guesses.slice(0, TURNS_BEFORE_GROUP).map(({ closeness }) => closeness));
  const wanted = Math.min(FAMILY_RANK, Math.max(CLASS_RANK, best + 1));
  // GBIF leaves some ranks out (a reptile has no order), so take the next one down that it has.
  return lineage.slice(wanted).find((group) => group !== null)!;
}

/** "European Pied Flycatcher" → "E······· P··· F·········". */
function maskedName(name: string): string {
  return name.replace(/(\p{L})([\p{L}’']*)/gu, (_word, first: string, rest: string) => first + '·'.repeat(rest.length));
}

/**
 * The hints open so far, in order.
 * @param commonNameOf A group's common name by its GBIF key, where it is known.
 */
export function openHints(
  puzzle: Puzzle,
  guesses: readonly Guess[],
  commonNameOf: (key: number) => string | undefined,
): Hint[] {
  const group = hintedGroup(puzzle, guesses);
  const groupName = commonNameOf(group.key);
  const hints: Hint[] = [
    { id: 'where', icon: 'map-pin', title: 'Where', text: whereText(puzzle) },
    { id: 'when', icon: 'calendar', title: 'When', text: whenText(puzzle) },
    {
      id: 'group',
      icon: 'tree',
      title: 'Group',
      text: groupName ? `It belongs to ${group.name} (${groupName}).` : `It belongs to ${group.name}.`,
    },
    { id: 'letters', icon: 'search', title: 'Name', text: maskedName(puzzle.commonName) },
    { id: 'photo', icon: 'camera', title: 'Photo', text: 'Your last clue.' },
  ];
  return hints.slice(0, guesses.length);
}
