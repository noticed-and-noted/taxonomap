/** The rows of the header search's listbox. */
import type { Destination } from '~/lib/destinations';
import type { NameHit } from '~/lib/gbif';
import type { Place } from '~/lib/geocode';

/** A row in the scrolling list: a mode or page, a species or group, or a place. */
export type OmniboxListOption =
  | { kind: 'destination'; id: string; destination: Destination; isCurrent: boolean }
  | { kind: 'taxon'; id: string; hit: NameHit; isRecent?: true }
  | { kind: 'place'; id: string; place: Place; isRecent?: true };

/** The row below the list that switches between searching species and searching places. */
export type OmniboxSwitch = { kind: 'place-search' | 'species-search'; id: string };

/** Any row in the header search. */
export type OmniboxOption = OmniboxListOption | OmniboxSwitch;

/** A run of rows, under a label where the list holds more than one kind. */
export interface OmniboxGroup {
  id: string;
  label?: string;
  /** Its first row's index among every row, which the highlight counts by. */
  start: number;
  options: OmniboxListOption[];
}
