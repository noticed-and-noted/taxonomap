const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const fullFmt = new Intl.NumberFormat('en');

/** Upper-cases the first character: "birds" → "Birds". */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * A noun that takes a plain "s", in the form a count needs: "record" for 1, "records" otherwise.
 * @param count How many there are.
 * @param noun The singular ("record", "cell").
 */
export function pluralise(count: number, noun: string): string {
  return count === 1 ? noun : `${noun}s`;
}

/** 1.2M, 34K, 950 */
export function compact(value: number): string {
  return compactFmt.format(value);
}

const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;
const agoFmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/**
 * How long ago a date was, in its largest whole unit: "today", "yesterday", "3 days ago", "2 months ago".
 * A date ahead of now reads as today. Days are the viewer's own, so a record dated yesterday is never "today".
 * @param isoDate YYYY, YYYY-MM or YYYY-MM-DD.
 */
export function timeAgo(isoDate: string, now = new Date()): string {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(0, (today - Date.parse(isoDate)) / MS_PER_DAY);
  if (days < DAYS_PER_MONTH) return agoFmt.format(-days, 'day');
  if (days < DAYS_PER_YEAR) return agoFmt.format(-Math.floor(days / DAYS_PER_MONTH), 'month');
  return agoFmt.format(-Math.floor(days / DAYS_PER_YEAR), 'year');
}

/** 1,234,567 */
export function full(value: number): string {
  return fullFmt.format(value);
}

const TENTH_OF_A_PERCENT = 0.001;
const TEN_PERCENT = 0.1;

/** A share as a percentage: "<0.1%" for slivers, one decimal under 10% ("4.2%"), whole above ("37%"). */
export function percent(fraction: number): string {
  if (fraction > 0 && fraction < TENTH_OF_A_PERCENT) return '<0.1%';
  // Decide on the rounded value, so 9.96% reads "10%" rather than "10.0%".
  const roundedTenths = Math.round(fraction * 1000) / 10;
  const digits = roundedTenths < TEN_PERCENT * 100 ? 1 : 0;
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** Built on first use. */
let regionNames: Intl.DisplayNames | undefined;

/** GBIF's code for records with no known country, which `Intl` would call "Unknown Region". */
const UNKNOWN_COUNTRY_CODE = 'ZZ';

/** ISO 3166-1 alpha-2 → English country name (falls back to the code). */
export function countryName(code: string): string {
  if (code.toUpperCase() === UNKNOWN_COUNTRY_CODE) return 'Unknown country';
  try {
    regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * Picked months in a few words: one by name, an unbroken run as "Apr to Jun", any other set as a count.
 * @param months Month numbers, 1 to 12, in any order.
 */
export function monthsLabel(months: readonly number[]): string {
  const sorted = [...months].sort((first, second) => first - second);
  const first = sorted[0]!;
  const last = sorted.at(-1)!;
  if (sorted.length === 1) return MONTHS[first - 1]!;
  const isRun = last - first === sorted.length - 1;
  return isRun ? `${MONTHS[first - 1]} to ${MONTHS[last - 1]}` : `${sorted.length} months`;
}

export const MONTH_NAMES = [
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
] as const;

export const CONTINENT_LABELS: Record<string, string> = {
  AFRICA: 'Africa',
  ANTARCTICA: 'Antarctica',
  ASIA: 'Asia',
  EUROPE: 'Europe',
  NORTH_AMERICA: 'North America',
  OCEANIA: 'Oceania',
  SOUTH_AMERICA: 'South America',
};

export const IUCN_LABELS: Record<string, string> = {
  EX: 'Extinct',
  EW: 'Extinct in the wild',
  CR: 'Critically endangered',
  EN: 'Endangered',
  VU: 'Vulnerable',
  NT: 'Near threatened',
  LC: 'Least concern',
  DD: 'Data deficient',
};

/** "10 m", "1 km", "26.3 km". */
export function distance(metres: number): string {
  return metres >= 1000 ? `${Math.round(metres / 100) / 10} km` : `${Math.round(metres)} m`;
}

const COORDINATE_DECIMALS = 2;

/** "30.04° N, 31.24° E" */
export function coordinates(lng: number, lat: number): string {
  const latitude = `${Math.abs(lat).toFixed(COORDINATE_DECIMALS)}° ${lat < 0 ? 'S' : 'N'}`;
  const longitude = `${Math.abs(lng).toFixed(COORDINATE_DECIMALS)}° ${lng < 0 ? 'W' : 'E'}`;
  return `${latitude}, ${longitude}`;
}

const areaFmt = new Intl.NumberFormat('en', { maximumSignificantDigits: 2 });

/** A width to two significant figures: "16 km", "130 km". */
export function roundedKm(km: number): string {
  return `${areaFmt.format(km)} km`;
}

/** An area to two significant figures: "1,200 km²", "0.38 km²". */
export function roundedArea(km2: number): string {
  return `${areaFmt.format(km2)} km²`;
}

export const BASIS_LABELS: Record<string, string> = {
  HUMAN_OBSERVATION: 'Human observation',
  PRESERVED_SPECIMEN: 'Preserved specimen',
  MACHINE_OBSERVATION: 'Machine observation',
  MATERIAL_SAMPLE: 'Material sample',
  FOSSIL_SPECIMEN: 'Fossil specimen',
  LIVING_SPECIMEN: 'Living specimen',
  MATERIAL_CITATION: 'Material citation',
  OCCURRENCE: 'Occurrence',
  OBSERVATION: 'Observation',
};

export const RANK_LABELS: Record<string, string> = {
  K: 'Kingdom',
  P: 'Phylum',
  C: 'Class',
  O: 'Order',
  F: 'Family',
  G: 'Genus',
  S: 'Species',
  KINGDOM: 'Kingdom',
  PHYLUM: 'Phylum',
  CLASS: 'Class',
  ORDER: 'Order',
  FAMILY: 'Family',
  GENUS: 'Genus',
  SPECIES: 'Species',
  SUBSPECIES: 'Subspecies',
};

/** Up to two capital initials of a name, shown where a record has no photo. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}
