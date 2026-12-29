/** Which dots Explore is asked for, apart from the mode, so entering GIS mode can bring them along (`mode.ts`). */
import { computed } from 'nanostores';
import type { OccurrenceFilter } from '~/lib/gbif';
import { EVERY_DOT } from '~/lib/map/dotTiles';
import { $occurrenceFilter } from './filters';
import { TAXON_GROUPS, type TaxonGroup } from './taxon';
import { codecs, urlAtom } from './url-sync';

/** Whether the viewer has asked for dots in Explore. */
export const $dots = urlAtom(codecs.bool('dots', { scope: 'map' }));

/** A set of dots, by its files' name, and what to call it. */
export interface DotSetChoice {
  name: string;
  label: string;
}

// The bake names the groups as the filter does (`KINDS` in scripts/dots/places.py).
const setNameOf = ({ label }: TaxonGroup) => label.toLowerCase();

/** Every set of dots baked: all the records, then each quick group's. */
export const DOT_SETS: readonly DotSetChoice[] = [
  { name: EVERY_DOT, label: 'All records' },
  ...TAXON_GROUPS.map((group) => ({ name: setNameOf(group), label: group.label })),
];

/** The set of dots for a filter: every record's for none, a quick group's for its taxa alone, else null. */
function dotSetFor({ taxonKeys = [], ...others }: OccurrenceFilter): string | null {
  if (Object.keys(others).length > 0) return null;
  if (taxonKeys.length === 0) return EVERY_DOT;
  const isPicked = ({ taxa }: TaxonGroup) =>
    taxa.length === taxonKeys.length && taxa.every(({ key }) => taxonKeys.includes(key));
  const group = TAXON_GROUPS.find(isPicked);
  return group ? setNameOf(group) : null;
}

/** The set of dots Explore asks for with its filters; null for the hexagons. */
export const $exploreDotSet = computed([$dots, $occurrenceFilter], (isOn, filter) => (isOn ? dotSetFor(filter) : null));
