/**
 * What the map draws. In Analyse with a species picked, that species' records in Analyse's years; in Migration, its
 * month, from citizen science datasets alone when asked, narrowed by the filters Analyse keeps. Everywhere else, the
 * filters.
 */
import { computed } from 'nanostores';
import { MONTHS_IN_YEAR, type OccurrenceFilter } from '~/lib/gbif';
import { CITIZEN_SCIENCE_KEYS } from '~/lib/analyse/citizen-science';
import { wrapStep } from '~/lib/analyse/timeline';
import {
  $analyseCitizenScience,
  $analyseGroup,
  $analyseMonth,
  $analysePlaying,
  $analyseTaxon,
  $analyseView,
  $analyseYears,
  $analyseMeasure,
  yearsIncluded,
} from './analyse';
import { $occurrenceFilter } from './filters';
import { $mode } from './mode';

/**
 * The species' records in Analyse's years, every month; null outside Analyse or with no species picked. Spread takes
 * every record of the species: only GBIF's plain density tiles count each cell's records year by year, and they can't
 * apply the other filters.
 */
export const $analyseFilter = computed(
  [$mode, $analyseView, $analyseTaxon, $analyseYears, $analyseCitizenScience, $occurrenceFilter],
  (mode, view, taxonKey, years, isCitizenScience, filter): OccurrenceFilter | null => {
    if (mode !== 'analyse' || taxonKey === null) return null;
    if (view === 'spread') return { taxonKey, year: yearsIncluded(years) };
    // Analyse has no What or When: a hand-written link's taxa and dates give way to its own.
    const { taxonKeys: _taxa, eventDate: _dates, ...kept } = filter;
    const datasets = isCitizenScience ? CITIZEN_SCIENCE_KEYS : undefined;
    return { ...kept, taxonKey, year: yearsIncluded(years), ...(datasets && { datasets }) };
  },
);

/** The records the map draws and counts. */
export const $mapFilter = computed(
  [$analyseFilter, $analyseView, $analyseMonth, $occurrenceFilter],
  (analyse, view, month, filter): OccurrenceFilter => {
    if (!analyse) return filter;
    return view === 'migration' ? { ...analyse, months: [month] } : analyse;
  },
);

/**
 * What the map compares its records with when Migration's measure is the group share: the same records of the
 * species' whole group (all birds, say), cell by cell. Null when the map draws plain record counts.
 */
export const $mapBaseline = computed(
  [$mapFilter, $analyseFilter, $analyseView, $analyseMeasure, $analyseGroup],
  (filter, analyse, view, measure, group): OccurrenceFilter | null => {
    if (!analyse || view !== 'migration' || measure !== 'group' || !group) return null;
    return { ...filter, taxonKey: group.key };
  },
);

/** The months the map loads ahead while Migration plays (the next two), so each step finds its tiles waiting. */
const STEPS_WHILE_PLAYING = [1, 2];

/** The months the map loads ahead while paused: the next, for the on button. */
const STEPS_WHILE_PAUSED = [1];

/** Migration's coming months as the map would draw them (records and baseline), to load after the month shown. */
export const $mapUpcoming = computed(
  [$mapFilter, $mapBaseline, $analyseFilter, $analyseView, $analyseMonth, $analysePlaying],
  (filter, baseline, analyse, view, month, isPlaying) => {
    if (!analyse || view !== 'migration') return [];
    return (isPlaying ? STEPS_WHILE_PLAYING : STEPS_WHILE_PAUSED).map((step) => {
      const months = [wrapStep(month, step, 1, MONTHS_IN_YEAR)];
      return { filter: { ...filter, months }, baseline: baseline && { ...baseline, months } };
    });
  },
);

/** Migration's month before the map's, and its records as the map would draw them, for a cell's change; else null. */
export const $mapPrevious = computed(
  [$mapFilter, $analyseFilter, $analyseView, $analyseMonth],
  (filter, analyse, view, month): { month: number; filter: OccurrenceFilter } | null => {
    if (!analyse || view !== 'migration') return null;
    const previousMonth = wrapStep(month, -1, 1, MONTHS_IN_YEAR);
    return { month: previousMonth, filter: { ...filter, months: [previousMonth] } };
  },
);
