/** How GIS mode words its comparisons and hexagons. */
import { compact, full, pluralise } from '~/lib/format';
import { changePercent, type AgainstUsual } from './figures';
import { USUAL_YEARS } from './years';

/** A change against a usual year, with the way it went. */
export interface ChangeText {
  /** "▲ 12%", or a dash with nothing to compare with. */
  text: string;
  /** The same for a screen reader: "Up 12%". */
  spoken: string;
  direction: 'up' | 'down' | 'none';
}

/** The change against a usual year. */
export function changeText(figure: AgainstUsual): ChangeText {
  const percent = changePercent(figure);
  if (percent === null) return { text: '–', spoken: 'Nothing to compare with', direction: 'none' };
  const size = `${full(Math.abs(percent))}%`;
  if (percent === 0) return { text: size, spoken: 'No change', direction: 'none' };
  return percent > 0
    ? { text: `▲ ${size}`, spoken: `Up ${size}`, direction: 'up' }
    : { text: `▼ ${size}`, spoken: `Down ${size}`, direction: 'down' };
}

/** The years that make a usual one: "2020 to 2024". */
export const usualYearsText = (year: number): string => `${year - USUAL_YEARS} to ${year - 1}`;

/** "19 hexagons", "1 hexagon". */
export const hexagonsText = (count: number): string => `${full(count)} ${pluralise(count, 'hexagon')}`;

const THOUSAND = 1000;
const MILLION = 1_000_000;
/** The least shown in thousands: a smaller number fits as it is. */
const LEAST_SHORTENED = 10_000;

/** How many records, short enough for a table: "9,457", "243K", "1.2M". */
export function amountText(count: number): string {
  if (count < LEAST_SHORTENED) return full(count);
  return compact(count < MILLION ? Math.round(count / THOUSAND) * THOUSAND : count);
}

/** Names in a sentence: "A", "A and B", "A, B and C". */
export const joinNames = (names: readonly string[]): string => new Intl.ListFormat('en-GB').format(names);
