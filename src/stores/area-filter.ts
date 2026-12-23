/** The records in each of Areas mode's areas, under the map's filters. */
import { computed } from 'nanostores';
import { areaFilter } from '~/lib/areas/data';
import type { OccurrenceFilter } from '~/lib/gbif';
import { $areas, $selectedAreaIndex } from './areas';
import { $occurrenceFilter } from './filters';

/** Each area's records as an occurrence filter, in the areas' order. */
export const $areaFilters = computed([$areas, $occurrenceFilter], (areas, filter) =>
  areas.map((area) => areaFilter(area.shape, filter)),
);

/** The selected area's records; null with no areas. */
export const $selectedAreaFilter = computed(
  [$areaFilters, $selectedAreaIndex],
  (filters, index): OccurrenceFilter | null => filters[index] ?? null,
);
