/** Dates on a journey: a day count from the start, in a year without a leap day. */
import type { Journey } from './types';

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The month (1 to 12) and day of the month, so many days after setting off. */
export function dateOn(journey: Journey, daysIn: number): { month: number; day: number } {
  let { month, day } = journey.start;
  day += daysIn;
  while (day > MONTH_DAYS[month - 1]!) {
    day -= MONTH_DAYS[month - 1]!;
    month = (month % MONTH_DAYS.length) + 1;
  }
  return { month, day };
}

/** The month a journey has reached, 1 to 12. */
export const monthOn = (journey: Journey, daysIn: number): number => dateOn(journey, daysIn).month;

/** A month's English name, from 1 for January. */
export const monthName = (month: number): string => MONTH_NAMES[month - 1]!;

/** The date in words, such as "14 August". */
export function dateLabel(journey: Journey, daysIn: number): string {
  const { month, day } = dateOn(journey, daysIn);
  return `${day} ${monthName(month)}`;
}

/** Whether a baked set of months (a bit each, January lowest) has this one. */
export const hasMonth = (months: number | undefined, month: number): boolean =>
  months !== undefined && (months & (1 << (month - 1))) !== 0;

const DAYS_IN_YEAR = 365;
/** The day of the year with the least northern daylight. */
const MIDWINTER = 355;
const AXIAL_TILT = 23.44;

/** Hours of daylight at a latitude so many days into a journey. */
export function daylightHours(journey: Journey, daysIn: number, lat: number): number {
  const { month, day } = dateOn(journey, daysIn);
  const dayOfYear = MONTH_DAYS.slice(0, month - 1).reduce((sum, days) => sum + days, day);
  const tilt = -AXIAL_TILT * Math.cos(((dayOfYear - MIDWINTER) / DAYS_IN_YEAR) * 2 * Math.PI);
  const toRadians = Math.PI / 180;
  const sunset = -Math.tan(lat * toRadians) * Math.tan(tilt * toRadians);
  return (Math.acos(Math.max(-1, Math.min(1, sunset))) / Math.PI) * 24;
}
