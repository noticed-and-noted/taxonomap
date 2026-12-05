/**
 * Analyse mode's choices, in the URL so an analysis can be shared: the species (`ak`), the view (`av`, Migration or
 * Spread), the years included (`ayr`, its own range, apart from the When filter), Migration's month (`am`) and
 * Spread's year (`ay`).
 */
import { atom, type WritableAtom } from 'nanostores';
import { RECORD_MEASURES, type RecordingGroup } from '~/lib/analyse/effort';
import { MIN_RECORDS } from '~/lib/analyse/spread';
import { PLAYBACK_SPEED_NAMES } from '~/lib/analyse/timeline';
import { $fitOnSearch } from './fit-search';
import { flyToRecords } from './fly-to-taxa';
import { codecs, urlAtom, type UrlCodec } from './url-sync';

export const ANALYSE_VIEWS = ['migration', 'spread'] as const;
export type AnalyseView = (typeof ANALYSE_VIEWS)[number];

/** The first year Analyse includes until the viewer picks another; earlier years can be picked, back to 1900. */
export const ANALYSE_FIRST_YEAR = 2000;

/** The earliest year Analyse offers: before it, too few records are mapped to say much. */
export const ANALYSE_EARLIEST_YEAR = 1900;

/** Most years a range can span, so Migration's and Spread's bars stay wide enough to read and pick. */
export const ANALYSE_MAX_YEARS = 30;

/** Years included, first and last; null is the default, `ANALYSE_FIRST_YEAR` to this year. */
export type YearSpan = readonly [first: number, last: number] | null;

/** The last year Analyse offers: this one. */
export function analyseLastYear(): number {
  return new Date().getFullYear();
}

/**
 * Clamps a span to Analyse's years (1900 to this one) and its longest span, or null when it is the default. Past the
 * longest span, the range keeps its last year and gives up its first.
 */
export function clampYears(first: number, last: number): YearSpan {
  const lastYear = analyseLastYear();
  const start = Math.min(Math.max(first, ANALYSE_EARLIEST_YEAR), lastYear);
  const to = Math.min(Math.max(last, start), lastYear);
  const from = Math.max(start, to - ANALYSE_MAX_YEARS + 1);
  return from === ANALYSE_FIRST_YEAR && to === lastYear ? null : [from, to];
}

const yearsCodec: UrlCodec<YearSpan> = {
  key: 'ayr',
  default: null,
  scope: 'map',
  history: 'replace',
  parse(raw) {
    const match = /^(\d{4})-(\d{4})$/.exec(raw);
    if (!match) return undefined;
    // A hand-written range may run backwards; it still names the same years.
    const [first, last] = [Number(match[1]), Number(match[2])].sort((left, right) => left - right);
    return clampYears(first!, last!);
  },
  // Never asked for the default (null): it is left out of the URL.
  serialize: (span) => `${span![0]}-${span![1]}`,
};

const monthCodec: UrlCodec<number> = {
  key: 'am',
  default: 1,
  scope: 'map',
  history: 'replace',
  parse: (raw) => (/^(?:[1-9]|1[0-2])$/.test(raw) ? Number(raw) : undefined),
  serialize: (month) => String(month),
};

const minRecordsCodec: UrlCodec<number> = {
  key: 'amr',
  default: MIN_RECORDS,
  scope: 'map',
  history: 'replace',
  parse: (raw) => (/^[1-9]\d*$/.test(raw) ? Number(raw) : undefined),
  serialize: (count) => String(count),
};

const yearCodec: UrlCodec<number | null> = {
  key: 'ay',
  default: null,
  scope: 'map',
  history: 'replace',
  parse: (raw) => (/^\d{4}$/.test(raw) ? Number(raw) : undefined),
  // Never asked for the default (null): it is left out of the URL.
  serialize: (year) => String(year),
};

/** The species being analysed, by GBIF key; null shows the picker. */
export const $analyseTaxon = urlAtom(
  // GBIF's keys start at 1: anything else in a link is no taxon at all.
  codecs.int('ak', null, { scope: 'map', parse: (raw) => (/^[1-9]\d*$/.test(raw) ? Number(raw) : undefined) }),
);
export const $analyseView = urlAtom(codecs.enumOf('av', ANALYSE_VIEWS, 'migration', { scope: 'map' }));
export const $analyseYears = urlAtom(yearsCodec);
/** Migration's month, 1 (January) to 12. */
export const $analyseMonth = urlAtom(monthCodec);
/** Spread's year; null is the last year included. */
export const $analyseYear = urlAtom(yearCodec);
/** Only records from citizen science datasets (`acs`), in both views (see lib/analyse/citizen-science.ts). */
export const $analyseCitizenScience = urlAtom(codecs.bool('acs', { scope: 'map', history: 'replace' }));
/** How fast both views play through their bars (`apl`; see lib/analyse/timeline.ts). */
export const $analysePlayback = urlAtom(
  codecs.enumOf('apl', PLAYBACK_SPEED_NAMES, 'normal', { scope: 'map', history: 'replace' }),
);
/** Spread's map as a heat map of records per cell, rather than by first record (`ash`). */
export const $spreadHeat = urlAtom(codecs.bool('ash', { scope: 'map', history: 'replace' }));
/**
 * How both views adjust for recording effort, on their bars and maps (`ame`). It was once Migration's group share
 * alone, so `ame=1` reads as that.
 */
export const $analyseMeasure = urlAtom(
  codecs.enumOf('ame', RECORD_MEASURES, 'none', {
    scope: 'map',
    history: 'replace',
    parse: (raw) => (raw === '1' ? 'group' : RECORD_MEASURES.find((measure) => measure === raw)),
  }),
);
/** The fewest records a hexagon needs before either view draws it (`amr`); Spread's cells count from it too. */
export const $analyseMinRecords = urlAtom(minRecordsCodec);
/** Spread's map showing only the year picked, rather than everything up to it (`asy`). */
export const $spreadYearOnly = urlAtom(codecs.bool('asy', { scope: 'map', history: 'replace' }));

/** The group the species being analysed is compared with; null until looked up, or with none. */
export const $analyseGroup = atom<RecordingGroup | null>(null);

/** The years a span covers, filling in every year Analyse offers for null. */
export function yearsIncluded(span: YearSpan): readonly [number, number] {
  return span ?? [ANALYSE_FIRST_YEAR, analyseLastYear()];
}

/** Picks a species and the view to open it in, and moves the map to its records when search does too. */
export function analyseSpecies(key: number, view: AnalyseView): void {
  $analyseTaxon.set(key);
  $analyseView.set(view);
  if ($fitOnSearch.get()) void flyToRecords({ taxonKey: key, year: yearsIncluded($analyseYears.get()) });
}

/** One of Analyse's URL choices, with its value type erased, so they can be kept, put back and reset together. */
interface AnalyseChoice {
  get: () => unknown;
  set: (value: unknown) => void;
  reset: () => void;
}

function choice<T>(store: WritableAtom<T>, cleared: T): AnalyseChoice {
  return {
    get: () => store.get(),
    set: (value) => store.set(value as T),
    reset: () => store.set(cleared),
  };
}

/** Every Analyse choice in the URL, with the value that leaves it out. */
const ANALYSE_CHOICES: readonly AnalyseChoice[] = [
  choice($analyseTaxon, null),
  choice($analyseView, 'migration'),
  choice($analyseYears, null),
  choice($analyseMonth, monthCodec.default),
  choice($analyseYear, null),
  choice($spreadHeat, false),
  choice($spreadYearOnly, false),
  choice($analyseMeasure, 'none'),
  choice($analyseCitizenScience, false),
  choice($analysePlayback, 'normal'),
  choice($analyseMinRecords, MIN_RECORDS),
];

/** Analyse's choices at one moment, to put back later with `restoreAnalyse`. */
export type AnalyseChoices = readonly unknown[];

/** Analyse's choices as they are now. */
export function keepAnalyse(): AnalyseChoices {
  return ANALYSE_CHOICES.map((analyseChoice) => analyseChoice.get());
}

/** Puts back choices `keepAnalyse` kept. */
export function restoreAnalyse(choices: AnalyseChoices): void {
  ANALYSE_CHOICES.forEach((analyseChoice, index) => analyseChoice.set(choices[index]));
}

/** Drops Analyse's choices, so leaving it leaves nothing of it in the URL. */
export function resetAnalyse(): void {
  for (const analyseChoice of ANALYSE_CHOICES) analyseChoice.reset();
  $analyseGroup.set(null);
}

/** Whether Analyse's timeline is playing: only then does the map load Migration's next months ahead. */
export const $analysePlaying = atom(false);
