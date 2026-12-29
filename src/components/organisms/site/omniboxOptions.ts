/** The rows of the header search's listbox. */
import type { NameHit } from '~/lib/gbif';
import type { Place } from '~/lib/geocode';
import { TAXON_GROUPS, type TaxonGroup } from '~/stores/taxon';

/** A row in the header search: a species or group, a place, a group of Dots, or the switch between the two searches. */
export type OmniboxOption =
  | { kind: 'taxon'; id: string; hit: NameHit }
  | { kind: 'place-search'; id: string }
  | { kind: 'species-search'; id: string }
  | { kind: 'place'; id: string; place: Place }
  | { kind: 'group'; id: string; group: TaxonGroup };

/** The most places and species Dots' search lists, so each kind stays in sight. */
const MOST_PLACES = 4;
const MOST_TAXA = 8;

/** What picking each kind of row does in Dots, as the heading over the first of them says. */
export const DOT_HEADINGS: Partial<Record<OmniboxOption['kind'], { title: string; detail: string }>> = {
  group: { title: 'Group', detail: 'Shows only its dots' },
  place: { title: 'Places', detail: 'Goes there' },
  taxon: { title: 'Species', detail: 'Opens in Explore' },
};

/** The rows for what's typed in Dots: the groups it could be, whose dots can be shown; places; then species. */
export function dotOptions(query: string, places: readonly Place[], hits: readonly NameHit[]): OmniboxOption[] {
  const typed = query.trim().toLowerCase();
  const groups = typed ? TAXON_GROUPS.filter(({ label }) => label.toLowerCase().startsWith(typed)) : [];
  return [
    ...groups.map((group): OmniboxOption => ({ kind: 'group', id: `omni-group-${group.label.toLowerCase()}`, group })),
    ...places
      .slice(0, MOST_PLACES)
      .map((place, index): OmniboxOption => ({ kind: 'place', id: `omni-place-${index}`, place })),
    ...hits.slice(0, MOST_TAXA).map((hit): OmniboxOption => ({ kind: 'taxon', id: `omni-taxon-${hit.key}`, hit })),
  ];
}
