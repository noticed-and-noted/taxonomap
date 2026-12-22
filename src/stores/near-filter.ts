/** The records Near me lists: its circle and month, under the map's filters. */
import { computed } from 'nanostores';
import type { OccurrenceFilter } from '~/lib/gbif';
import { nearFilter, type Area } from '~/lib/near/data';
import { $occurrenceFilter } from './filters';
import { $nearAt, $nearRadius, $nearThisMonth } from './near';

/** The area around the pin, with the month and filters that apply in it; null until a pin is set. */
export const $nearArea = computed(
  [$nearAt, $nearRadius, $nearThisMonth, $occurrenceFilter],
  (position, radiusKm, isThisMonth, filter): Area | null =>
    position && { ...position, radiusKm, filter, ...(isThisMonth && { month: new Date().getMonth() + 1 }) },
);

/** The area as an occurrence filter; null until a pin is set. */
export const $nearFilter = computed($nearArea, (area): OccurrenceFilter | null => area && nearFilter(area));
