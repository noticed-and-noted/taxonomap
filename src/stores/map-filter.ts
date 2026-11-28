/**
 * What the map draws. In Analyse with a species picked, that species' records in Analyse's years (and, in Migration,
 * its month), from citizen science datasets alone when asked, narrowed by the filters Analyse keeps; everywhere else,
 * the filters.
 */
import { computed } from 'nanostores';
import type { OccurrenceFilter } from '~/lib/gbif';
import { CITIZEN_SCIENCE_KEYS } from '~/lib/analyse/citizen-science';
import {
  $analyseCitizenScience,
  $analyseGroup,
  $analyseMonth,
  $analyseTaxon,
  $analyseView,
  $analyseYears,
  $analyseMeasure,
  yearsIncluded,
} from './analyse';
import { $occurrenceFilter } from './filters';
import { $mode } from './mode';

/** The species' records in Analyse's years, every month; null outside Analyse or with no species picked. */
export const $analyseFilter = computed(
  [$mode, $analyseTaxon, $analyseYears, $analyseCitizenScience, $occurrenceFilter],
  (mode, taxonKey, years, isCitizenScience, filter): OccurrenceFilter | null => {
    if (mode !== 'analyse' || taxonKey === null) return null;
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
